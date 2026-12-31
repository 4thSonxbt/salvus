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

// 7. Tron address (T + 34 base58) -> chain "trx", never Solana, and the
// verdict is unknown with no RPC calls.
{
  const { calls } = stubFetch(async () => ({
    ok: true,
    status: 200,
    json: async () => ({}),
  }));
  const TRON = "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t"; // 34 base58 chars
  const res = await lookupAddress(TRON);
  check("tron address -> trx chain", res.chain, "trx");
  check("tron lookup -> hasSpent null", res.hasSpent, null);
  check(
    "tron -> unknown verdict, never exposed",
    assessRisk(res.chain, res.address, res.hasSpent, res.isContract),
    "unknown",
  );
  check("tron lookup makes no RPC calls", calls.length, 0);
}

// 8. EVM address queried across all five chains: activity on Base and
// Arbitrum -> exposed, with per-chain details.
{
  const EVM = "0x1111111111111111111111111111111111111111";
  const nonceFor = (url: string) => {
    const spent = url.includes("base-rpc") || url.includes("arbitrum");
    return { result: spent ? "0x5" : "0x0" };
  };
  stubFetch(async (url) => {
    if (!url.includes("rpc.publicnode.com")) {
      return { ok: true, status: 200, json: async () => ({ result: "0x0" }) };
    }
    const method = url; // nonce/code share the url; parse via call order below
    void method;
    return { ok: true, status: 200, json: async () => nonceFor(url) };
  });
  // eth_getCode must return "0x"; override by inspecting the request body.
  globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
    const body = JSON.stringify(init?.body ?? "") as string;
    const isCode = body.includes("eth_getCode");
    if (isCode) {
      return { ok: true, status: 200, json: async () => ({ result: "0x" }) };
    }
    return {
      ok: true,
      status: 200,
      json: async () => nonceFor(String(url)),
    };
  }) as typeof fetch;
  const res = await lookupAddress(EVM);
  check("evm address -> eth chain", res.chain, "eth");
  check("evm activity on any chain -> spent true", res.hasSpent, true);
  check(
    "evm activity -> exposed verdict",
    assessRisk(res.chain, res.address, res.hasSpent, res.isContract),
    "exposed",
  );
  check("evmDetails has 5 chains", res.evmDetails?.length, 5);
  check(
    "evmDetails reports per-chain nonce",
    res.evmDetails?.find((d) => d.chain === "base")?.nonce,
    5,
  );
  check(
    "evmDetails ethereum nonce is 0",
    res.evmDetails?.find((d) => d.chain === "ethereum")?.nonce,
    0,
  );
}

// 9. Fresh EVM address: all five chains succeed with nonce 0 -> safe_for_now.
{
  globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
    const body = JSON.stringify(init?.body ?? "") as string;
    if (body.includes("eth_getCode")) {
      return { ok: true, status: 200, json: async () => ({ result: "0x" }) };
    }
    return { ok: true, status: 200, json: async () => ({ result: "0x0" }) };
  }) as typeof fetch;
  const res = await lookupAddress("0x2222222222222222222222222222222222222222");
  check("fresh evm address -> spent false", res.hasSpent, false);
  check(
    "fresh evm -> safe_for_now",
    assessRisk(res.chain, res.address, res.hasSpent, res.isContract),
    "safe_for_now",
  );
}

// 10. One EVM chain fails and nothing confirms activity -> null, never safe.
{
  globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
    const body = JSON.stringify(init?.body ?? "") as string;
    if (body.includes("eth_getCode")) {
      return { ok: true, status: 200, json: async () => ({ result: "0x" }) };
    }
    if (/polygon|1rpc\.io\/matic/.test(String(url))) {
      return { ok: false, status: 500, json: async () => ({}) };
    }
    return { ok: true, status: 200, json: async () => ({ result: "0x0" }) };
  }) as typeof fetch;
  const res = await lookupAddress("0x3333333333333333333333333333333333333333");
  check("partial EVM failure -> hasSpent null", res.hasSpent, null);
  check(
    "partial EVM failure -> unknown verdict",
    assessRisk(res.chain, res.address, res.hasSpent, res.isContract),
    "unknown",
  );
}

// 11. EIP-7702 delegated EOA (code 0xef0100...) is an account, not a contract.
{
  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    const body = JSON.stringify(init?.body ?? "") as string;
    if (body.includes("eth_getCode")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ result: "0xef0100a9d4b74f3a28e0b4f5f1b1e2b3c4d5e6f70809" }),
      };
    }
    return { ok: true, status: 200, json: async () => ({ result: "0x1" }) };
  }) as typeof fetch;
  const res = await lookupAddress("0x4444444444444444444444444444444444444444");
  check("EIP-7702 code -> not a contract", res.isContract, false);
  check(
    "EIP-7702 with activity -> exposed",
    assessRisk(res.chain, res.address, res.hasSpent, res.isContract),
    "exposed",
  );
}

// 12. Contract with activity on Ethereum -> still no_private_key, not exposed.
{
  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    const body = JSON.stringify(init?.body ?? "") as string;
    if (body.includes("eth_getCode")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ result: "0x6080604052600460" }),
      };
    }
    if (String(_url).includes("ethereum-rpc")) {
      return { ok: true, status: 200, json: async () => ({ result: "0x12" }) };
    }
    return { ok: true, status: 200, json: async () => ({ result: "0x0" }) };
  }) as typeof fetch;
  const res = await lookupAddress("0x5555555555555555555555555555555555555555");
  check("contract detected", res.isContract, true);
  check(
    "contract with activity -> no_private_key",
    assessRisk(res.chain, res.address, res.hasSpent, res.isContract),
    "no_private_key",
  );
}

globalThis.fetch = realFetch;


// 8. Invalid format never reaches the network and reports invalid=true.
{
  const { calls } = stubFetch(async () => ({
    ok: true,
    status: 200,
    json: async () => ({}),
  }));
  const res = await lookupAddress("bc1qnotavalidaddress");
  check("invalid bech32 -> invalid flag", res.invalid, true);
  check("invalid bech32 -> null history", res.hasSpent, null);
  check("invalid bech32 -> no fetch calls", calls.length, 0);
}
{
  const { calls } = stubFetch(async () => ({
    ok: true,
    status: 200,
    json: async () => ({}),
  }));
  const res = await lookupAddress("1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNz");
  check("legacy bad checksum -> invalid flag", res.invalid, true);
  check("legacy bad checksum -> no fetch calls", calls.length, 0);
}
{
  const { calls } = stubFetch(async () => ({
    ok: true,
    status: 200,
    json: async () => ({ chain_stats: { spent_txo_count: 0 } }),
  }));
  const res = await lookupAddress("bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq");
  check("valid bech32 -> not invalid", res.invalid, false);
  check("valid bech32 -> fetched", calls.length > 0, true);
}
// 11. Base RPC fails on first attempt, retry succeeds -> exposed, base listed.
{
  const baseAttempts: Record<string, number> = {};
  globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    const body = JSON.stringify(init?.body ?? "") as string;
    const isBase = u.includes("base-rpc");
    if (isBase) baseAttempts[u] = (baseAttempts[u] ?? 0) + 1;
    const failBase = isBase && baseAttempts[u] === 1; // first attempt fails
    if (body.includes("eth_getCode")) {
      if (failBase) return { ok: false, status: 500, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => ({ result: "0x" }) };
    }
    if (failBase) return { ok: false, status: 500, json: async () => ({}) };
    return {
      ok: true,
      status: 200,
      json: async () => ({ result: isBase ? "0x5" : "0x0" }),
    };
  }) as typeof fetch;
  const res = await lookupAddress("0x6666666666666666666666666666666666666666");
  check("retry recovers base -> spent true", res.hasSpent, true);
  check(
    "retry recovers base -> exposed verdict",
    assessRisk(res.chain, res.address, res.hasSpent, res.isContract),
    "exposed"
  );
  check(
    "retry recovers base -> base ok with activity",
    res.evmDetails?.find((d) => d.chain === "base")?.ok,
    true
  );
  check(
    "retry recovers base -> base nonce listed",
    res.evmDetails?.find((d) => d.chain === "base")?.nonce,
    5
  );
}

// 12. One network fails even after retry, no activity -> unknown with the
// partial-failure flag (never a format complaint, never safe).
{
  globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    const body = JSON.stringify(init?.body ?? "") as string;
    if (/polygon|1rpc\.io\/matic/.test(u)) {
      return { ok: false, status: 500, json: async () => ({}) };
    }
    if (body.includes("eth_getCode")) {
      return { ok: true, status: 200, json: async () => ({ result: "0x" }) };
    }
    return { ok: true, status: 200, json: async () => ({ result: "0x0" }) };
  }) as typeof fetch;
  const res = await lookupAddress("0x7777777777777777777777777777777777777777");
  check("persisting failure -> hasSpent null", res.hasSpent, null);
  check("persisting failure -> evmPartial true", res.evmPartial, true);
  check(
    "persisting failure -> unknown verdict",
    assessRisk(res.chain, res.address, res.hasSpent, res.isContract),
    "unknown"
  );
}

// 13. Primary RPC fails on both attempts; backup answers nonce > 0 -> exposed.
{
  globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    const body = JSON.stringify(init?.body ?? "") as string;
    const primaryDead = u.includes("ethereum-rpc.publicnode.com");
    if (primaryDead) return { ok: false, status: 500, json: async () => ({}) };
    if (body.includes("eth_getCode")) {
      return { ok: true, status: 200, json: async () => ({ result: "0x" }) };
    }
    const nonce = u.includes("eth.drpc.org") || u.includes("cloudflare-eth.com") ? "0x5" : "0x0";
    return { ok: true, status: 200, json: async () => ({ result: nonce }) };
  }) as typeof fetch;
  const res = await lookupAddress("0x8888888888888888888888888888888888888888");
  check("backup recovers -> spent true", res.hasSpent, true);
  check(
    "backup recovers -> exposed verdict",
    assessRisk(res.chain, res.address, res.hasSpent, res.isContract),
    "exposed"
  );
  check(
    "backup recovers -> ethereum ok via backup",
    res.evmDetails?.find((d) => d.chain === "ethereum")?.ok,
    true
  );
  check(
    "backup recovers -> ethereum nonce listed",
    res.evmDetails?.find((d) => d.chain === "ethereum")?.nonce,
    5
  );
}

// 14. Every endpoint of one network fails, others show no activity ->
// unknown with the partial-failure flag (never safe, never format wording).
{
  globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    const body = JSON.stringify(init?.body ?? "") as string;
    if (u.includes("base-rpc") || u.includes("mainnet.base.org")) {
      return { ok: false, status: 500, json: async () => ({}) };
    }
    if (body.includes("eth_getCode")) {
      return { ok: true, status: 200, json: async () => ({ result: "0x" }) };
    }
    return { ok: true, status: 200, json: async () => ({ result: "0x0" }) };
  }) as typeof fetch;
  const res = await lookupAddress("0x9999999999999999999999999999999999999999");
  check("all base endpoints fail -> hasSpent null", res.hasSpent, null);
  check("all base endpoints fail -> evmPartial true", res.evmPartial, true);
  check(
    "all base endpoints fail -> base not ok",
    res.evmDetails?.find((d) => d.chain === "base")?.ok,
    false
  );
}

// 15. One network shows activity while another fails -> exposed, not unknown.
{
  globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    const body = JSON.stringify(init?.body ?? "") as string;
    if (/polygon|1rpc\.io\/matic/.test(u)) {
      return { ok: false, status: 500, json: async () => ({}) };
    }
    if (body.includes("eth_getCode")) {
      return { ok: true, status: 200, json: async () => ({ result: "0x" }) };
    }
    const nonce = u.includes("base-rpc") || u.includes("mainnet.base.org") ? "0x3" : "0x0";
    return { ok: true, status: 200, json: async () => ({ result: nonce }) };
  }) as typeof fetch;
  const res = await lookupAddress("0xaaaa888888888888888888888888888888888888");
  check("activity wins over failure -> spent true", res.hasSpent, true);
  check(
    "activity wins -> exposed verdict",
    assessRisk(res.chain, res.address, res.hasSpent, res.isContract),
    "exposed"
  );
  check(
    "activity wins -> base listed active",
    res.evmDetails?.find((d) => d.chain === "base")?.nonce,
    3
  );
}

// 16. Polygon primary fails on both attempts; backup answers nonce > 0 -> exposed.
{
  globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
    const u = String(url);
    const body = JSON.stringify(init?.body ?? "") as string;
    if (u.includes("polygon-bor-rpc.publicnode.com")) {
      return { ok: false, status: 500, json: async () => ({}) };
    }
    if (body.includes("eth_getCode")) {
      return { ok: true, status: 200, json: async () => ({ result: "0x" }) };
    }
    const backup = u.includes("polygon.drpc.org") || u.includes("1rpc.io/matic");
    return { ok: true, status: 200, json: async () => ({ result: backup ? "0x2" : "0x0" }) };
  }) as typeof fetch;
  const res = await lookupAddress("0x" + "b".repeat(40));
  check("polygon backup recovers -> spent true", res.hasSpent, true);
  check(
    "polygon backup recovers -> exposed verdict",
    assessRisk(res.chain, res.address, res.hasSpent, res.isContract),
    "exposed"
  );
  check(
    "polygon backup recovers -> polygon ok",
    res.evmDetails?.find((d) => d.chain === "polygon")?.ok,
    true
  );
}
// 8. P2PK funding detection: /txs' 25 newest transactions never show the
// genesis coinbase output, but the unspent P2PK output appears in /utxo.
const GENESIS = "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa";
{
  stubFetch(async (url) => {
    if (url.includes("/utxo")) {
      return {
        ok: true,
        status: 200,
        json: async () => [
          {
            scriptpubkey_type: "p2pk",
            scriptpubkey_hex: "21" + "02".repeat(33) + "ac",
          },
        ],
      };
    }
    if (url.includes("/txs")) {
      return {
        ok: true,
        status: 200,
        json: async () => [
          {
            vout: [
              {
                scriptpubkey_address: GENESIS,
                scriptpubkey_type: "p2pkh",
                scriptpubkey_hex: "76a914" + "11".repeat(20) + "88ac",
              },
            ],
          },
        ],
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({ chain_stats: { spent_txo_count: 0 } }),
    };
  });
  const res = await lookupAddress(GENESIS);
  check("genesis P2PK funding -> p2pkFunded true", res.p2pkFunded, true);
  check(
    "genesis P2PK-funded unspent -> exposed",
    assessRisk(res.chain, res.address, res.hasSpent, res.isContract, res.p2pkFunded ?? null),
    "exposed"
  );
}

// 9. Unspent P2PKH with no P2PK funding stays safe.
{
  const addr = "1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2";
  stubFetch(async (url) => {
    if (url.includes("/utxo")) {
      return {
        ok: true,
        status: 200,
        json: async () => [
          {
            scriptpubkey_type: "p2pkh",
            scriptpubkey_hex: "76a914" + "11".repeat(20) + "88ac",
          },
        ],
      };
    }
    if (url.includes("/txs")) {
      return {
        ok: true,
        status: 200,
        json: async () => [
          {
            vout: [
              {
                scriptpubkey_address: addr,
                scriptpubkey_type: "p2pkh",
                scriptpubkey_hex: "76a914" + "11".repeat(20) + "88ac",
              },
            ],
          },
        ],
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({ chain_stats: { spent_txo_count: 0 } }),
    };
  });
  const res = await lookupAddress(addr);
  check("unspent P2PKH p2pkFunded false", res.p2pkFunded, false);
  check(
    "unspent P2PKH -> safe_for_now",
    assessRisk(res.chain, res.address, res.hasSpent, res.isContract, res.p2pkFunded ?? null),
    "safe_for_now"
  );
}

// 10. Spent address -> exposed, and the /txs lookup is skipped.
{
  const { calls } = stubFetch(async (url) => {
    if (url.includes("/txs")) {
      return { ok: true, status: 200, json: async () => [] };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({ chain_stats: { spent_txo_count: 3 } }),
    };
  });
  const res = await lookupAddress("3J98t1WpEZ73CNmQviecrnyiWrnqRhWNLy");
  check("spent -> exposed", res.hasSpent, true);
  check("spent skips /txs lookup", calls.filter((c) => c.includes("/txs")).length, 0);
}

// 11. Failed /txs inspection on an unspent address -> unknown, never safe.
{
  stubFetch(async (url) => {
    if (url.includes("/utxo")) {
      return { ok: false, status: 500, json: async () => ({ error: "boom" }) };
    }
    if (url.includes("/txs")) {
      return { ok: false, status: 500, json: async () => ({ error: "boom" }) };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({ chain_stats: { spent_txo_count: 0 } }),
    };
  });
  const res = await lookupAddress("1dice8EMZmqKvrGE4Qc9bUFf9PX3xaYDp");
  check("failed /txs -> p2pkFunded null", res.p2pkFunded, null);
  check(
    "failed /txs unspent -> unknown",
    assessRisk(res.chain, res.address, res.hasSpent, res.isContract, res.p2pkFunded ?? null),
    "unknown"
  );
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exitCode = failed === 0 ? 0 : 1;