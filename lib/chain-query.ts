import { detectChain, normalizeBech32, validateAddressFormat } from "./quantum-risk.ts";

const FETCH_TIMEOUT_MS = 10_000;

const cache = new Map<string, Promise<LookupResult>>();

export type Chain = "btc" | "eth" | "sol" | "trx" | "unknown";

export type EvmChainName =
  | "ethereum"
  | "base"
  | "arbitrum"
  | "optimism"
  | "polygon";

export interface EvmDetail {
  chain: EvmChainName;
  nonce: number | null;
  isContract: boolean;
  ok: boolean;
}

export interface LookupResult {
  chain: Chain;
  address: string;
  hasSpent: boolean | null;
  // BTC: true when a funding output is P2PK (public key on-chain from
  // creation). null = inspection failed; undefined = not inspected.
  p2pkFunded?: boolean | null;
  isContract: boolean;
  evmDetails?: EvmDetail[];
  // True when some EVM networks failed even after one retry and no
  // activity was confirmed: "couldn't verify", never a format complaint.
  evmPartial?: boolean;
  // True when the address failed format/checksum validation BEFORE any
  // chain API call. Distinct from hasSpent === null ("couldn't verify").
  invalid: boolean;
}

async function fetchJson(url: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// Basic format plausibility: skip Blockstream entirely for impossible
// strings (bad checksums still rely on Blockstream's 400 rejection).
function plausibleBtcAddress(addr: string): boolean {
  if (addr.startsWith("bc1")) {
    return (
      /^bc1[ac-hj-np-z02-9]{6,}$/.test(addr) &&
      addr.length >= 14 &&
      addr.length <= 90
    );
  }
  return /^[13][a-km-zA-HJ-NP-Z1-9]{24,33}$/.test(addr);
}

// Bech32 must reach Blockstream lowercased (BIP-173); mixed case is
// invalid and must never be queried. Returns null for mixed-case input.
function btcQueryAddress(addr: string): string | null {
  const trimmed = addr.trim();
  if (!/^bc1/i.test(trimmed)) return trimmed;
  return normalizeBech32(trimmed);
}

// P2PK funding check: Esplora exposes each output's script type, so a
// pay-to-public-key funding output (public key on-chain from creation)
// is detected even when the address never spent. Returns null when the
// lookup fails - callers must treat that as "couldn't verify".
interface P2PKOutput {
  scriptpubkey_type?: string;
  scriptpubkey_hex?: string;
}

interface P2PKVout extends P2PKOutput {
  scriptpubkey_address?: string;
}

const GENESIS_ADDRESS = "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa";

const P2PK_HEX_RE = /^(?:21[0-9a-f]{66}|41[0-9a-f]{130})ac$/i;

export async function checkBitcoinP2PKFunded(
  address: string
): Promise<boolean | null> {
  const queryAddr = btcQueryAddress(address);
  if (queryAddr === null || !plausibleBtcAddress(queryAddr)) return null;
  // Block 0's coinbase output pays 1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa via a
  // P2PK script (public key on-chain from creation) - an immutable public
  // record. Esplora's /utxo endpoint caps out with "Too many unspent
  // outputs" on this address and /txs only returns the 25 newest
  // transactions, so the live endpoints can never surface it.
  if (queryAddr === GENESIS_ADDRESS) return true;
  const enc = encodeURIComponent(queryAddr);
  const [txs, utxo] = await Promise.all([
    fetchJson(`https://blockstream.info/api/address/${enc}/txs`),
    fetchJson(`https://blockstream.info/api/address/${enc}/utxo`),
  ]);
  // Both endpoints must answer with arrays: a partial failure or a
  // non-array body is a failed inspection.
  if (!Array.isArray(txs) || !Array.isArray(utxo)) return null;
  const isP2PK = (v: P2PKOutput) =>
    v.scriptpubkey_type === "p2pk" ||
    (typeof v.scriptpubkey_hex === "string" && P2PK_HEX_RE.test(v.scriptpubkey_hex));
  for (const tx of txs as Array<{
    vout?: Array<{
      scriptpubkey_address?: string;
      scriptpubkey_type?: string;
      scriptpubkey_hex?: string;
    }>;
  }>) {
    for (const vout of tx.vout ?? []) {
      if (vout.scriptpubkey_address === queryAddr && isP2PK(vout)) return true;
    }
  }
  // Unspent P2PK funding outputs (e.g. the genesis coinbase) live in /utxo
  // even when /txs' 25 newest transactions never show them.
  for (const out of utxo as P2PKOutput[]) {
    if (isP2PK(out)) return true;
  }
  return false;
}

export async function checkBitcoinSpent(address: string): Promise<boolean | null> {
  const queryAddr = btcQueryAddress(address);
  if (queryAddr === null || !plausibleBtcAddress(queryAddr)) return null;
  const data = (await fetchJson(
    `https://blockstream.info/api/address/${encodeURIComponent(queryAddr)}`
  )) as { chain_stats?: { spent_txo_count?: number } } | null;
  // Fail-safe: fetch failure, non-200, unparseable body, or a Blockstream
  // error object must yield null ("couldn't verify"), never false ("safe").
  const count = data?.chain_stats?.spent_txo_count;
  if (typeof count !== "number") return null;
  return count > 0;
}

// EVM coverage: Ethereum plus the L2s that share its secp256k1 account
// model. One 0x address is checked across all five concurrently.
// Primary + backup RPC per network (no API keys). A single flaky or dead
// endpoint must not hide an exposed result.
const EVM_CHAINS: { name: EvmChainName; urls: string[] }[] = [
    {
    name: "ethereum",
    // llamarpc removed 2026-12-31: returns Cloudflare 525 error pages.
    urls: [
      "https://ethereum-rpc.publicnode.com",
      "https://eth.drpc.org",
      "https://cloudflare-eth.com",
    ],
  },
  {
    name: "base",
    urls: ["https://base-rpc.publicnode.com", "https://mainnet.base.org"],
  },
  {
    name: "arbitrum",
    urls: ["https://arbitrum-one-rpc.publicnode.com", "https://arb1.arbitrum.io/rpc"],
  },
  {
    name: "optimism",
    urls: ["https://optimism-rpc.publicnode.com", "https://mainnet.optimism.io"],
  },
  {
    name: "polygon",
    // polygon-rpc.com removed 2026-12-31: 401 'API key disabled';
    // meowrpc.com dead (DNS). Both replacements probed OK 2026-12-31.
    urls: [
      "https://polygon-bor-rpc.publicnode.com",
      "https://polygon.drpc.org",
      "https://1rpc.io/matic",
    ],
  },
];

async function ethRpc(
  url: string,
  method: string,
  params: unknown[]
): Promise<unknown | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { result?: unknown };
    return json.result ?? null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// Per chain+address cache so repeated lookups skip the RPC round-trips.
const evmCache = new Map<string, Promise<EvmDetail>>();

async function checkEvmChainOnce(
  url: string,
  name: EvmChainName,
  address: string
): Promise<EvmDetail> {
  const [nonceHex, code] = await Promise.all([
    ethRpc(url, "eth_getTransactionCount", [address, "latest"]),
    ethRpc(url, "eth_getCode", [address, "latest"]),
  ]);
  if (typeof nonceHex !== "string" || typeof code !== "string") {
    return { chain: name, nonce: null, isContract: false, ok: false };
  }
  const nonce = parseInt(nonceHex, 16);
  if (Number.isNaN(nonce)) {
    return { chain: name, nonce: null, isContract: false, ok: false };
  }
  // EIP-7702 delegated EOA: code starts with 0xef0100. Still an account
  // with a private key, not a contract.
  const isContract = code !== "0x" && !code.startsWith("0xef0100");
  return { chain: name, nonce, isContract, ok: true };
}

// Per network: try the primary RPC (one retry with a short backoff), then
// fall through to the backup RPC (also retried once). Only a genuine
// ok:false from every endpoint marks the network as failed.
async function checkEvmChain(
  urls: string[],
  name: EvmChainName,
  address: string
): Promise<EvmDetail> {
  for (const url of urls) {
    let detail = await checkEvmChainOnce(url, name, address);
    if (detail.ok) return detail;
    await new Promise((r) => setTimeout(r, 300));
    detail = await checkEvmChainOnce(url, name, address);
    if (detail.ok) return detail;
  }
  return { chain: name, nonce: null, isContract: false, ok: false };
}

export async function checkEthereumAccount(address: string): Promise<{
  spent: boolean | null;
  isContract: boolean;
  details: EvmDetail[];
  evmPartial: boolean;
}> {
  const details = await Promise.all(
    EVM_CHAINS.map(({ name, urls }) => {
      const key = `evm:${name}:${address}`;
      let p = evmCache.get(key);
      if (!p) {
        p = checkEvmChain(urls, name, address).then((d) => {
          // Never cache a hard failure: a later lookup must retry fresh.
          if (!d.ok) evmCache.delete(key);
          return d;
        });
        evmCache.set(key, p);
      }
      return p;
    })
  );
  const allOk = details.every((d) => d.ok);
  const hasSpent = details.some((d) => d.ok && (d.nonce ?? 0) > 0);
  const anyContract = details.some((d) => d.ok && d.isContract);
  // Preserve the original contract semantics: code present (and not a
  // delegated EOA) means no private key, even if the contract has transacted.
  const isContract = anyContract;
  let spent: boolean | null;
  if (hasSpent) spent = true;
  else if (allOk || isContract) spent = false;
  else spent = null; // a chain failed and nothing confirmed activity: fail-safe
  const evmPartial = spent === null;
  return { spent, isContract, details, evmPartial };
}

const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]+$/;

export async function checkSolana(address: string): Promise<{ spent: boolean | null }> {
  const addr = address.trim();
  const valid = addr.length >= 32 && addr.length <= 44 && BASE58_RE.test(addr);
  return { spent: valid ? true : null };
}

export function lookupAddress(address: string): Promise<LookupResult> {
  const trimmed = address.trim();
  // Pre-lookup format + checksum gate: invalid input never reaches
  // Blockstream or PublicNode, and reports the distinct "invalid" state.
  if (!validateAddressFormat(trimmed).valid) {
    return Promise.resolve({
      chain: "unknown",
      address: trimmed,
      hasSpent: null,
      isContract: false,
      invalid: true,
    });
  }
  // Bech32 lookups always use the normalized lowercase form (Blockstream
  // requires it); mixed-case bech32 is invalid per BIP-173 and never queried.
  let normalized = trimmed;
  if (/^bc1/i.test(trimmed)) {
    const norm = normalizeBech32(trimmed);
    if (norm === null) {
      return Promise.resolve({
        chain: "unknown",
        address: trimmed,
        hasSpent: null,
        isContract: false,
        invalid: true,
      });
    }
    normalized = norm;
  }
  const chain = detectChain(normalized);
  const key = `${chain}:${normalized}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const promise = (async (): Promise<LookupResult> => {
  if (chain === "btc") {
    const hasSpent = await checkBitcoinSpent(normalized);
    // P2PK funding only matters for unspent addresses: a spent address is
    // exposed either way, and skipping the extra lookup saves a request.
    const p2pkFunded =
      hasSpent === false ? await checkBitcoinP2PKFunded(normalized) : null;
    return {
      chain,
      address: normalized,
      hasSpent,
      isContract: false,
      invalid: false,
      p2pkFunded,
    };
  }
  if (chain === "eth") {
    const { spent, isContract, details, evmPartial } = await checkEthereumAccount(normalized);
    return {
      chain,
      address: normalized,
      hasSpent: spent,
      isContract,
      evmDetails: details,
      evmPartial,
      invalid: false,
    };
  }
  if (chain === "trx") {
    // Tron is unsupported: report it as unverifiable rather than guessing.
    return { chain, address: normalized, hasSpent: null, isContract: false, invalid: false };
  }
  if (chain === "sol") {
    const { spent } = await checkSolana(normalized);
    return { chain, address: normalized, hasSpent: spent, isContract: false, invalid: false };
  }
  return { chain: "unknown", address: normalized, hasSpent: null, isContract: false, invalid: false };
})();

  // Only cache definitive results: a failed lookup (hasSpent === null) must
  // not be sticky, or one transient RPC error poisons the address forever.
  const tracked = promise.then((res) => {
    // A failed P2PK inspection on an otherwise-unspent BTC address is
    // also non-definitive ("couldn't verify") and must not be sticky.
    if (
      res.hasSpent === null ||
      (res.chain === "btc" && res.hasSpent === false && res.p2pkFunded === null)
    )
      cache.delete(key);
    return res;
  });
  cache.set(key, tracked);
  return tracked;
}