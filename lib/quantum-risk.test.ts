import assert from "node:assert/strict";
import { detectChain, assessRisk } from "./quantum-risk.ts";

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

console.log(`\n${passed} passed, ${failed} failed`);
process.exitCode = failed === 0 ? 0 : 1;