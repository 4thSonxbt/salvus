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

export function detectChain(address: string): Chain {
  const addr = address.trim();
  if (!addr) return "unknown";
  if (addr.startsWith("1") || addr.startsWith("3") || addr.startsWith("bc1")) return "btc";
  if (addr.startsWith("0x") && HEX_40.test(addr.slice(2))) return "eth";
  // Tron: "T" + 34 base58 chars total. Checked before Solana so a Tron
  // address is never misidentified as a Solana one.
  if (addr.startsWith("T") && addr.length === 34 && BASE58.test(addr))
    return "trx";
  if (!addr.startsWith("0x") && addr.length >= 32 && addr.length <= 44 && BASE58.test(addr)) return "sol";
  return "unknown";
}

export function getBitcoinAddressType(address: string): BitcoinAddressType {
  const addr = address.trim();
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