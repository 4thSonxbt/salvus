import assert from "node:assert/strict";
import { detectChain, assessRisk, getBitcoinAddressType } from "./quantum-risk.ts";

let passed = 0;
let failed = 0;

function check(name: string, actual: unknown, expected: unknown): void {
  try {
    assert.equal(actual, expected);
    passed++;
    console.log(`PASS  ${name}`);
  } catch {
    failed++;
    console.log(`FAIL  ${name} — expected ${expected}, got ${actual}`);
  }
}

const BTC = "bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq";
const ETH = "0x" + "ab".repeat(20); // 0x + 40 hex chars
const SOL = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM"; // base58, 44 chars

// detectChain
check("detectChain btc (bc1)", detectChain(BTC), "btc");
check("detectChain eth (0x+40hex)", detectChain(ETH), "eth");
check("detectChain sol (base58 44)", detectChain(SOL), "sol");
check("detectChain garbage", detectChain("!!!not-an-address%%%"), "unknown");
check("detectChain trims whitespace", detectChain(`  ${ETH} `), "eth");

// assessRisk
check("sol -> exposed", assessRisk("sol", SOL, null), "exposed");
check("btc taproot -> exposed", assessRisk("btc", "bc1p" + "x".repeat(58), null), "exposed");
check("btc p2pkh spent -> exposed", assessRisk("btc", BTC, true), "exposed");
check("btc p2pkh unspent -> safe_for_now", assessRisk("btc", BTC, false), "safe_for_now");
check("btc p2pkh history unknown -> unknown", assessRisk("btc", BTC, null), "unknown");
check("eth contract -> no_private_key", assessRisk("eth", ETH, true, true), "no_private_key");
check("eth account spent -> exposed", assessRisk("eth", ETH, true), "exposed");
check("eth account unspent -> safe_for_now", assessRisk("eth", ETH, false), "safe_for_now");
check("eth history unknown -> unknown", assessRisk("eth", ETH, null), "unknown");
check("unknown chain -> unknown", assessRisk("unknown", "garbage", true), "unknown");

// Fail-safe: malformed inputs with unknown history must never read safe.
check(
  "btc invalid bech32 + null history -> unknown",
  assessRisk("btc", "bc1qnotavalidaddress", null),
  "unknown",
);
check(
  "btc invalid legacy checksum + null history -> unknown",
  assessRisk("btc", "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNz", null),
  "unknown",
);
check("detectChain short eth -> unknown", detectChain("0x1234"), "unknown");

// BIP-173 bech32 casing
const BTC_UPPER = "BC1QY3TCHWJF2VTVHDFJDEJEX972P5YV2D4YV6627T";
const BTC_LOWER = "bc1qy3tchwjf2vtvhdfjdejex972p5yv2d4yv6627t";
check("detectChain upper bc1 -> btc", detectChain(BTC_UPPER), "btc");
check("detectChain lower bc1 -> btc", detectChain(BTC_LOWER), "btc");
check("upper bc1q type -> p2wpkh", getBitcoinAddressType(BTC_UPPER), "p2wpkh");
check("lower bc1q type -> p2wpkh", getBitcoinAddressType(BTC_LOWER), "p2wpkh");
check(
  "upper bc1q unspent -> safe_for_now",
  assessRisk("btc", BTC_UPPER, false),
  "safe_for_now",
);
check(
  "lower bc1q unspent -> safe_for_now",
  assessRisk("btc", BTC_LOWER, false),
  "safe_for_now",
);
const TAP_UPPER = "BC1P" + "X".repeat(58);
check("detectChain upper bc1p -> btc", detectChain(TAP_UPPER), "btc");
check("upper bc1p type -> taproot", getBitcoinAddressType(TAP_UPPER), "taproot");
check("upper bc1p -> exposed", assessRisk("btc", TAP_UPPER, null), "exposed");
check("mixed-case Bc1q -> unknown", detectChain("Bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq"), "unknown");
check("mixed-case bc1Q -> unknown", detectChain("bc1Qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq"), "unknown");
check("mixed-case type -> unknown", getBitcoinAddressType("Bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq"), "unknown");
check("mixed-case assessRisk -> unknown", assessRisk("unknown", "Bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq", false), "unknown");
const BTC_UPPER_ZERO = "BC1QAR0SRRR7XF" + "KVY5L643LYDNW9RE59GTZZWF5MDQ";
check("upper bc1q with 0 -> btc", detectChain(BTC_UPPER_ZERO), "btc");
check("upper bc1q with 0 -> p2wpkh", getBitcoinAddressType(BTC_UPPER_ZERO), "p2wpkh");
check("sol still sol", detectChain("Vote111111111111111111111111111111111111111"), "sol");
check("sol base58 unaffected", detectChain(SOL), "sol");

console.log(`\n${passed} passed, ${failed} failed`);
process.exitCode = failed === 0 ? 0 : 1;