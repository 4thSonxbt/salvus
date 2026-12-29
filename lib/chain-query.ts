import { detectChain } from "./quantum-risk.ts";

const FETCH_TIMEOUT_MS = 10_000;

const cache = new Map<string, Promise<LookupResult>>();

export type Chain = "btc" | "eth" | "sol" | "unknown";

export interface LookupResult {
  chain: Chain;
  address: string;
  hasSpent: boolean | null;
  isContract: boolean;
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

export async function checkBitcoinSpent(address: string): Promise<boolean | null> {
  if (!plausibleBtcAddress(address)) return null;
  const data = (await fetchJson(
    `https://blockstream.info/api/address/${encodeURIComponent(address)}`
  )) as { chain_stats?: { spent_txo_count?: number } } | null;
  // Fail-safe: fetch failure, non-200, unparseable body, or a Blockstream
  // error object must yield null ("couldn't verify"), never false ("safe").
  const count = data?.chain_stats?.spent_txo_count;
  if (typeof count !== "number") return null;
  return count > 0;
}

const ETH_RPC_URL = "https://ethereum-rpc.publicnode.com";

async function ethRpc(method: string, params: unknown[]): Promise<unknown | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(ETH_RPC_URL, {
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

export async function checkEthereumAccount(
  address: string
): Promise<{ spent: boolean | null; isContract: boolean }> {
  try {
    const [nonceHex, code] = await Promise.all([
      ethRpc("eth_getTransactionCount", [address, "latest"]),
      ethRpc("eth_getCode", [address, "latest"]),
    ]);
    if (typeof nonceHex !== "string" || typeof code !== "string") {
      return { spent: null, isContract: false };
    }
    const nonce = parseInt(nonceHex, 16);
    if (Number.isNaN(nonce)) return { spent: null, isContract: false };
    // EIP-7702 delegated EOA: code starts with 0xef0100. Still an account
    // with a private key, not a contract.
    const isDelegatedEoa = code.startsWith("0xef0100");
    const isContract = code !== "0x" && !isDelegatedEoa;
    return { spent: nonce > 0, isContract };
  } catch {
    return { spent: null, isContract: false };
  }
}

const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]+$/;

export async function checkSolana(address: string): Promise<{ spent: boolean | null }> {
  const addr = address.trim();
  const valid = addr.length >= 32 && addr.length <= 44 && BASE58_RE.test(addr);
  return { spent: valid ? true : null };
}

export function lookupAddress(address: string): Promise<LookupResult> {
  const trimmed = address.trim();
  const chain = detectChain(trimmed);
  const key = `${chain}:${trimmed}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const promise = (async (): Promise<LookupResult> => {
    if (chain === "btc") {
      const hasSpent = await checkBitcoinSpent(trimmed);
      return { chain, address: trimmed, hasSpent, isContract: false };
    }
    if (chain === "eth") {
      const { spent, isContract } = await checkEthereumAccount(trimmed);
      return { chain, address: trimmed, hasSpent: spent, isContract };
    }
    if (chain === "sol") {
      const { spent } = await checkSolana(trimmed);
      return { chain, address: trimmed, hasSpent: spent, isContract: false };
    }
    return { chain: "unknown", address: trimmed, hasSpent: null, isContract: false };
  })();

  // Only cache definitive results: a failed lookup (hasSpent === null) must
  // not be sticky, or one transient RPC error poisons the address forever.
  const tracked = promise.then((res) => {
    if (res.hasSpent === null) cache.delete(key);
    return res;
  });
  cache.set(key, tracked);
  return tracked;
}