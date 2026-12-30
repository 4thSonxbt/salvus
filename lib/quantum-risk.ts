export type Verdict = "exposed" | "safe_for_now" | "no_private_key" | "unknown";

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
  isContract?: boolean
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
    return "safe_for_now";
  }
  // eth
  if (isContract === true) return "no_private_key";
  if (hasSpent === null) return "unknown";
  if (hasSpent === true) return "exposed";
  return "safe_for_now";
}