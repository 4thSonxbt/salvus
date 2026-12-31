import assert from "node:assert/strict";
import {
  detectChain,
  assessRisk,
  getBitcoinAddressType,
  validateAddressFormat,
  EVM_MIGRATION_ADVICE,
  EVM_PARTIAL_FAILURE_MESSAGE,
  looksLikeSecretPhrase,
  SPENT_BTC_MIGRATION_ADVICE,
  SPENT_BTC_EXPLANATION,
} from "./quantum-risk.ts";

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


// Pre-lookup format + checksum validation
check("validate: malformed bech32 -> invalid", validateAddressFormat("bc1qnotavalidaddress").valid, false);
check("validate: valid bech32 bc1q -> valid", validateAddressFormat("bc1qy3tchwjf2vtvhdfjdejex972p5yv2d4yv6627t").valid, true);
check("validate: valid bech32 bc1q -> btc", validateAddressFormat("bc1qy3tchwjf2vtvhdfjdejex972p5yv2d4yv6627t").chain, "btc");
check("validate: uppercase BC1q -> valid", validateAddressFormat("BC1QY3TCHWJF2VTVHDFJDEJEX972P5YV2D4YV6627T").valid, true);
check("validate: valid taproot bc1p -> valid", validateAddressFormat("bc1pr4q7rk8gqey3ykx5z5y5quz9x39nxn8szr9eya8wqjgu0n").valid, true);
check("validate: bad bech32m checksum -> invalid", validateAddressFormat("bc1pr4q7rk8gqey3ykx5z5y5quz9x39nxn8szr9eya8wqjgu0X").valid, false);
check("validate: mixed case -> invalid", validateAddressFormat("Bc1qy3tchwjf2vtvhdfjdejex972p5yv2d4yv6627t").valid, false);
check("validate: legacy genesis address -> valid", validateAddressFormat("1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa").valid, true);
check("validate: legacy bad checksum -> invalid", validateAddressFormat("1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNz").valid, false);
check("validate: valid eth -> valid", validateAddressFormat("0x" + "ab".repeat(20)).valid, true);
check("validate: short eth -> invalid", validateAddressFormat("0x1234").valid, false);
check("validate: valid sol -> valid", validateAddressFormat("9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM").valid, true);
check("validate: tron -> valid but unsupported", validateAddressFormat("TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t").valid, true);
check("validate: tron chain", validateAddressFormat("TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t").chain, "trx");
check("validate: garbage -> invalid", validateAddressFormat("!!!not-an-address%%%").valid, false);

// Verdicts through the full assessRisk path with validated addresses
check("valid bc1q unspent -> safe_for_now", assessRisk("btc", "bc1qy3tchwjf2vtvhdfjdejex972p5yv2d4yv6627t", false), "safe_for_now");
check("valid bc1q uppercase unspent -> safe_for_now", assessRisk("btc", "BC1QY3TCHWJF2VTVHDFJDEJEX972P5YV2D4YV6627T", false), "safe_for_now");
check("valid bc1p taproot -> exposed", assessRisk("btc", "bc1pr4q7rk8gqey3ykx5z5y5quz9x39nxn8szr9eya8wqjgu0n", null), "exposed");

// Spent-BTC advice must warn against Taproot and name bc1q / 1...
check("advice names bc1q", SPENT_BTC_MIGRATION_ADVICE.includes("bc1q"), true);
check("advice names legacy 1...", SPENT_BTC_MIGRATION_ADVICE.includes("1…"), true);
check("advice warns against bc1p", SPENT_BTC_MIGRATION_ADVICE.includes("Do not use a new Taproot"), true);
check("explanation names bc1q", SPENT_BTC_EXPLANATION.includes("bc1q"), true);
check("explanation warns Taproot unsafe", SPENT_BTC_EXPLANATION.includes("Taproot public keys are visible from creation"), true);

    // Secret-phrase / private-key guard
check("guard: 12-word phrase -> true", looksLikeSecretPhrase("abandon ability able about above absorb absent arm"), true);
check("guard: two words -> true", looksLikeSecretPhrase("hunter2 correct horse"), true);
check("guard: 64 hex -> true", looksLikeSecretPhrase("a".repeat(64)), true);
check("guard: 0x + 64 hex -> true", looksLikeSecretPhrase("0x" + "ab".repeat(32)), true);
check("guard: valid eth -> false", looksLikeSecretPhrase("0x" + "ab".repeat(20)), false);
check("guard: valid bc1q -> false", looksLikeSecretPhrase("bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq"), false);
check("guard: valid sol -> false", looksLikeSecretPhrase("9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM"), false);


// EVM guidance wording (exposed EVM must never carry Bitcoin advice)
check(
  "EVM advice is the exact EVM sentence",
  EVM_MIGRATION_ADVICE,
  "Move funds to a fresh EVM account that has never sent a transaction on Ethereum, Base, Arbitrum, Optimism, or Polygon."
);
check("EVM advice has no Bitcoin wording", EVM_MIGRATION_ADVICE.includes("bc1q"), false);
check("EVM advice has no Taproot wording", EVM_MIGRATION_ADVICE.includes("Taproot"), false);
check(
  "partial failure message is exact",
  EVM_PARTIAL_FAILURE_MESSAGE,
  "The lookup could not reach every network. Try again."
);
check(
  "spent BTC advice still warns against Taproot",
  SPENT_BTC_MIGRATION_ADVICE.includes("Do not use a new Taproot"),
  true
);
check(
  "spent BTC advice still names bc1q and 1...",
  SPENT_BTC_MIGRATION_ADVICE.includes("bc1q") && SPENT_BTC_MIGRATION_ADVICE.includes("1…") ,
  true
);
// Base58 odd-length hex: legacy/P2SH addresses whose decoded hex is odd
// length must validate, and a genuinely bad checksum must still fail.
check(
  "odd-length hex legacy address validates",
  validateAddressFormat("1dice8EMZmqKvrGE4Qc9bUFf9PX3xaYDp").valid,
  true
);
check(
  "odd-length hex P2SH address validates",
  validateAddressFormat("3J98t1WpEZ73CNmQviecrnyiWrnqRhWNLy").valid,
  true
);
check(
  "bad checksum on odd-length hex still invalid",
  validateAddressFormat("1dice8EMZmqKvrGE4Qc9bUFf9PX3xaYDq").valid,
  false
);

// P2PK funding flips an unspent address to exposed; a failed inspection
// must not guess safe; a clean unspent address stays safe.
const GENESIS_ADDR = "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa";
check(
  "P2PK-funded unspent -> exposed",
  assessRisk("btc", GENESIS_ADDR, false, false, true),
  "exposed"
);
check(
  "failed P2PK inspection -> unknown",
  assessRisk("btc", GENESIS_ADDR, false, false, null),
  "unknown"
);
check(
  "clean unspent P2PKH -> safe_for_now",
  assessRisk("btc", GENESIS_ADDR, false, false, false),
  "safe_for_now"
);
check(
  "4-arg assessRisk still safe for unspent",
  assessRisk("btc", GENESIS_ADDR, false, false),
  "safe_for_now"
);

console.log(`\n${passed} passed, ${failed} failed`);
process.exitCode = failed === 0 ? 0 : 1;