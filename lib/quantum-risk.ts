export type Verdict =
  | "exposed"
  | "safe_for_now"
  | "no_private_key"
  | "unknown"
  | "invalid";

export type Chain = "btc" | "eth" | "sol" | "trx" | "unknown";

export type BitcoinAddressType =
  | "p2pk"
  | "taproot"
  | "p2pkh"
  | "p2wpkh"
  | "p2sh"
  | "p2wsh"
  | "unknown";

const HEX_40 = /^[0-9a-fA-F]{40}$/;
const BASE58 = /^[1-9A-HJ-NP-Za-km-z]+$/;
const BECH32_PREFIX = /^bc1/i;

// BIP-173: a bech32 address is case-insensitive but must be entirely
// lowercase or entirely uppercase. Mixed case is invalid. Returns the
// lowercased form, or null when the input is mixed-case (invalid).
export function normalizeBech32(addr: string): string | null {
  const hasLower = /[a-z]/.test(addr);
  const hasUpper = /[A-Z]/.test(addr);
  if (hasLower && hasUpper) return null;
  return addr.toLowerCase();
}

export function detectChain(address: string): Chain {
  const addr = address.trim();
  if (!addr) return "unknown";
  // BTC bech32 first: an all-uppercase BC1... normalizes to bc1..., while a
  // mixed-case variant is invalid ("unknown"). Either way it never falls
  // through to the Solana branch.
  if (BECH32_PREFIX.test(addr)) {
    const normalized = normalizeBech32(addr);
    return normalized === null ? "unknown" : "btc";
  }
  if (addr.startsWith("1") || addr.startsWith("3")) return "btc";
  if (addr.startsWith("0x") && HEX_40.test(addr.slice(2))) return "eth";
  // Tron: "T" + 34 base58 chars total. Checked before Solana so a Tron
  // address is never misidentified as a Solana one.
  if (addr.startsWith("T") && addr.length === 34 && BASE58.test(addr))
    return "trx";
  if (!addr.startsWith("0x") && addr.length >= 32 && addr.length <= 44 && BASE58.test(addr)) return "sol";
  return "unknown";
}

export function getBitcoinAddressType(address: string): BitcoinAddressType {
  let addr = address.trim();
  if (BECH32_PREFIX.test(addr)) {
    const normalized = normalizeBech32(addr);
    if (normalized === null) return "unknown"; // mixed case: invalid per BIP-173
    addr = normalized;
  }
  if (addr.startsWith("bc1p")) return "taproot";
  if (addr.startsWith("bc1q")) return "p2wpkh";
  if (addr.startsWith("1")) return "p2pkh";
  if (addr.startsWith("3")) return "p2sh";
  return "unknown";
}

export function assessRisk(
  chain: Chain,
  address: string,
  hasSpent: boolean | null,
  isContract?: boolean,
  p2pkFunded?: boolean | null
): Verdict {
  if (chain === "unknown") return "unknown";
  // Tron is not supported: never guess a verdict, and never show Solana's
  // inherent-exposure "exposed" for a Tron address.
  if (chain === "trx") return "unknown";
  if (chain === "sol") return "exposed";
  if (chain === "btc") {
    const type = getBitcoinAddressType(address);
    if (type === "taproot" || type === "p2pk") return "exposed";
    if (hasSpent === null) return "unknown";
    if (hasSpent === true) return "exposed";
    // A P2PK funding output puts the public key on-chain from creation
    // even when the address never spent (e.g. the genesis address).
    // A failed P2PK inspection (null) must never guess safe.
    if (p2pkFunded === true) return "exposed";
    if (p2pkFunded === null) return "unknown";
    return "safe_for_now";
  }
  // eth
  if (isContract === true) return "no_private_key";
  if (hasSpent === null) return "unknown";
  if (hasSpent === true) return "exposed";
  return "safe_for_now";
}

/* ---------------- Address format validation (pre-lookup) ----------------
   Runs BEFORE any chain API call so malformed input never reaches
   Blockstream or PublicNode. Pure JS: no new dependencies. */

const BECH32_CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
const BECH32_GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
const BECH32M_CONST = 0x2bc830a3;
const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

function bech32Polymod(values: number[]): number {
  let chk = 1;
  for (const v of values) {
    const b = chk >> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i++) chk ^= (b >> i) & 1 ? BECH32_GEN[i] : 0;
  }
  return chk;
}

function bech32HrpExpand(hrp: string): number[] {
  const codes = [...hrp].map((c) => c.charCodeAt(0));
  return codes.map((c) => c >> 5).concat([0], codes.map((c) => c & 31));
}

// BIP-173 / BIP-350 checksum: bech32 for witness v0, bech32m for v1.
function bech32AddressValid(addr: string): boolean {
  const sep = addr.lastIndexOf("1");
  if (sep < 2 || sep > 90) return false;
  const data = addr.slice(sep + 1);
  if (data.length < 7 || addr.length > 90) return false;
  const values: number[] = [];
  for (const c of data) {
    const idx = BECH32_CHARSET.indexOf(c);
    if (idx === -1) return false;
    values.push(idx);
  }
  const witnessVersion = values[0];
  if (witnessVersion > 16) return false;
  if (values.length - 1 < 6) return false; // witness program + checksum
  // The checksum characters are part of the polymod input; a valid
  // address yields const 1 (bech32) or 0x2bc830a3 (bech32m).
  // Verify input is hrp-expand + all data chars (checksum included); the
  // trailing zeros are encoder-only.
  const expanded = bech32HrpExpand(addr.slice(0, sep)).concat(values);
  const poly = bech32Polymod(expanded);
  if (witnessVersion === 0) return poly === 1;
  if (witnessVersion === 1) return poly === BECH32M_CONST;
  return false; // v2+ not standardised for mainnet
}

/* ---- Minimal pure-JS SHA-256 (for Base58Check checksums) ---- */
const SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
  0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

function sha256(bytes: Uint8Array): Uint8Array {
  const H = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c,
    0x1f83d9ab, 0x5be0cd19,
  ];
  const bitLen = bytes.length * 8;
  const padded = new Uint8Array((((bytes.length + 8) >> 6) << 6) + 64);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const dv = new DataView(padded.buffer);
  dv.setUint32(padded.length - 4, bitLen >>> 0);
  dv.setUint32(padded.length - 8, Math.floor(bitLen / 0x100000000));
  const w = new Uint32Array(64);
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 =
        ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^
        ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^
        (w[i - 15] >>> 3);
      const s1 =
        ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^
        ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^
        (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 =
        ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 =
        ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a;
      a = (t1 + t2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0; H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
  }
  const out = new Uint8Array(32);
  const odv = new DataView(out.buffer);
  H.forEach((v, i) => odv.setUint32(i * 4, v));
  return out;
}

function base58Decode(addr: string): Uint8Array | null {
  let num = 0n;
  for (const c of addr) {
    const idx = BASE58_ALPHABET.indexOf(c);
    if (idx === -1) return null;
    num = num * 58n + BigInt(idx);
  }
  let leadingZeros = 0;
  for (const c of addr) {
    if (c === "1") leadingZeros++;
    else break;
  }
  const rawHex = num.toString(16);
  // Odd-length hex must be left-padded to an EVEN length before byte
  // slicing; otherwise the bytes shift and the checksum breaks for
  // legacy/P2SH (1…/3…) addresses.
  const hex = rawHex.length % 2 === 0 ? rawHex : "0" + rawHex;
  const body = new Uint8Array(hex.length / 2);
  for (let i = 0; i < body.length; i++) body[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  const out = new Uint8Array(leadingZeros + body.length);
  out.set(body, leadingZeros);
  return out;
}

// Base58Check: last 4 bytes must equal the first 4 of double-SHA256.
function base58CheckValid(addr: string): boolean {
  const bytes = base58Decode(addr);
  if (bytes === null || bytes.length < 5) return false;
  const payload = bytes.slice(0, -4);
  const checksum = bytes.slice(-4);
  const hash = sha256(sha256(payload));
  return (
    hash[0] === checksum[0] &&
    hash[1] === checksum[1] &&
    hash[2] === checksum[2] &&
    hash[3] === checksum[3]
  );
}

export interface AddressFormat {
  valid: boolean;
  chain: Chain;
}

// Format + checksum validation before any network call. Tron stays a valid
// (unsupported) format: it must report "Couldn't verify", never "invalid".
export function validateAddressFormat(address: string): AddressFormat {
  const addr = address.trim();
  if (!addr) return { valid: false, chain: "unknown" };
  if (BECH32_PREFIX.test(addr)) {
    const normalized = normalizeBech32(addr);
    if (normalized === null) return { valid: false, chain: "btc" };
    return { valid: bech32AddressValid(normalized), chain: "btc" };
  }
  if (addr.startsWith("0x")) {
    const ok = HEX_40.test(addr.slice(2));
    return { valid: ok, chain: ok ? "eth" : "unknown" };
  }
  if (addr.startsWith("T") && addr.length === 34 && BASE58.test(addr))
    return { valid: true, chain: "trx" };
  if (
    (addr.startsWith("1") || addr.startsWith("3")) &&
    /^[13][a-km-zA-HJ-NP-Z1-9]{24,33}$/.test(addr)
  ) {
    return { valid: base58CheckValid(addr), chain: "btc" };
  }
  if (addr.length >= 32 && addr.length <= 44 && BASE58.test(addr))
    return { valid: true, chain: "sol" };
  return { valid: false, chain: "unknown" };
}

/* ---- Migration advice (shared by UI and tests) ----
   A fresh Taproot address is NOT a safe destination: its public key is
   visible from creation, so spent BTC must move to bc1q or 1... only. */
export const SPENT_BTC_MIGRATION_ADVICE =
  "Move funds to a fresh native SegWit address (bc1q) or a legacy address (1…) that has never spent. Do not use a new Taproot address (bc1p), because its public key is visible from the moment it is created.";

export const SPENT_BTC_EXPLANATION =
  "This Bitcoin address has spent outputs, so its public key is already on-chain and exposed to future quantum attacks. A fresh Taproot address is not a safe destination because Taproot public keys are visible from creation — use a fresh bc1q (native SegWit) or 1… (legacy P2PKH) address that has never spent.";

export const INVALID_ADDRESS_REASON =
  "This doesn't look like a valid BTC, ETH, L2, or SOL address. Check the format/checksum and try again.";

export const INVALID_ADDRESS_ACTION =
  "Double-check the address or paste it again.";

export const EVM_MIGRATION_ADVICE =
  "Move funds to a fresh EVM account that has never sent a transaction on Ethereum, Base, Arbitrum, Optimism, or Polygon.";

export const EVM_PARTIAL_FAILURE_MESSAGE =
  "The lookup could not reach every network. Try again.";

export const SECRET_WARNING =
  "Do not enter a seed phrase or private key. Salvus only needs your public wallet address.";

// Defensive guard: seed phrases (multiple words) and long hex/base58 private
// keys must never reach a lookup, the backend, or logs.
export function looksLikeSecretPhrase(value: string): boolean {
  const v = value.trim();
  if (!v) return false;
  // Seed phrases / recovery words: two or more whitespace-separated words.
  if (v.split(/\s+/).length >= 2) return true;
  // Raw hex private keys: 64 hex chars, with or without a 0x prefix.
  const hex = v.replace(/^0x/i, "");
  if (/^[a-fA-F0-9]{64}$/.test(hex)) return true;
  // Compressed/uncompressed WIF private keys (base58, starts 5/K/L).
  if (/^[5KLk][1-9A-HJ-NP-Za-km-z]{50}$/.test(v)) return true;
  return false;
}
