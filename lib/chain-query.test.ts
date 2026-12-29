import assert from "node:assert/strict";
import { checkBitcoinSpent, lookupAddress } from "./chain-query.ts";
import { assessRisk } from "./quantum-risk.ts";

let passed = 0;
let failed = 0;

function check(name: string, actual: unknown, expected: unknown): void {
  try {
    assert.equal(actual, expected);
    passed++;
    console.log(`PASS ${name}`);
  } catch {
    failed++;
    console.log(`FAIL ${name} — expected ${expected}, got ${actual}`);
  }
}

type StubResponse = {
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
};

const realFetch = globalThis.fetch;
function stubFetch(handler: (url: string) => Promise<StubResponse>) {
  const calls: string[] = [];
  globalThis.fetch = (async (url: unknown) => {
    calls.push(String(url));
    return handler(String(url));
  }) as typeof fetch;
  return { calls };
}

const VALID_BECH32 = "bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq";
const BAD_CHECKSUM_LEGACY = "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNz";
const MALFORMED_BECH32 = "bc1qnotavalidaddress";

// 1. Implausible bech32 string: verdict must be unknown and Blockstream
//    must not even be called.
{
  const { calls } = stubFetch(async () => ({
    ok: true,
    status: 200,
    json: async () => ({}),
  }));
  check(
    "bc1qnotavalidaddress -> null (no false safe)",
    await checkBitcoinSpent(MALFORMED_BECH32),
    null,
  );
  check("implausible address skips Blockstream", calls.length, 0);
}

// 2. Bad legacy checksum: Blockstream rejects with 400 + error object
//    -> null, never false.
{
  stubFetch(async () => ({
    ok: false,
    status: 400,
    json: async () => ({ error: "Address not found" }),
  }));
  check(
    "bad legacy checksum (400 error object) -> null",
    await checkBitcoinSpent(BAD_CHECKSUM_LEGACY),
    null,
  );
}

// 3. Valid unspent BTC -> false (safe_for_now downstream).
{
  stubFetch(async () => ({
    ok: true,
    status: 200,
    json: async () => ({ chain_stats: { spent_txo_count: 0 } }),
  }));
  check(
    "valid unspent btc -> false",
    await checkBitcoinSpent(VALID_BECH32),
    false,
  );
}

// 4. Valid spent BTC -> true (exposed downstream).
{
  stubFetch(async () => ({
    ok: true,
    status: 200,
    json: async () => ({ chain_stats: { spent_txo_count: 7 } }),
  }));
  check(
    "valid spent btc -> true",
    await checkBitcoinSpent(VALID_BECH32),
    true,
  );
}

// 5. Malformed input through the full lookup pipeline -> null history and
//    an "unknown" verdict, never safe_for_now.
{
  stubFetch(async () => ({
    ok: true,
    status: 200,
    json: async () => ({}),
  }));
  const res = await lookupAddress(MALFORMED_BECH32);
  check("lookup malformed -> hasSpent null", res.hasSpent, null);
  check(
    "lookup malformed -> unknown verdict",
    assessRisk(res.chain, res.address, res.hasSpent, res.isContract),
    "unknown",
  );
}

// 6. Short Ethereum address -> unknown chain (no RPC guess).
{
  stubFetch(async () => ({
    ok: true,
    status: 200,
    json: async () => ({}),
  }));
  const res = await lookupAddress("0x1234");
  check("short eth address -> unknown chain", res.chain, "unknown");
}

globalThis.fetch = realFetch;

console.log(`\n${passed} passed, ${failed} failed`);
process.exitCode = failed === 0 ? 0 : 1;