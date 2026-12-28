import { lookupAddress } from "./chain-query.ts";

const addresses = [
  "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa", // BTC (Satoshi genesis address)
  "0xde0B295669a9FD93d5F28D9Ec85E40f4cb697bAe", // ETH
  "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045", // Vitalik (EIP-7702 delegated EOA)
  "Vote111111111111111111111111111111111111111", // SOL (vote program)
  "notanaddress", // garbage
];

for (const addr of addresses) {
  const result = await lookupAddress(addr);
  console.log(
    `${result.chain.padEnd(7)} spent=${String(result.hasSpent).padEnd(5)} contract=${String(result.isContract).padEnd(5)} ${result.address}`
  );
}

// Assert: Vitalik is a delegated EOA, not a contract, and has sent transactions
const vitalik = await lookupAddress("0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045");
if (vitalik.isContract !== false || vitalik.hasSpent !== true) {
  console.log(
    `FAIL vitalik — expected isContract=false spent=true, got isContract=${vitalik.isContract} spent=${vitalik.hasSpent}`
  );
  process.exitCode = 1;
} else {
  console.log("PASS vitalik — isContract=false spent=true");
}

// cache check: second lookup of same address should resolve instantly
const t0 = performance.now();
await lookupAddress(addresses[0]);
console.log(`repeat lookup took ${(performance.now() - t0).toFixed(1)}ms (cached)`);