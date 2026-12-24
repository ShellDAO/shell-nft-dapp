import assert from "node:assert/strict";
import test from "node:test";
import { getBalance, getChainId, getPendingNonce } from "../scripts/lib/wallet.mjs";

const url = "http://localhost";
const address = `0x${"22".repeat(32)}`;

function mockResult(t, result) {
  t.mock.method(globalThis, "fetch", async () => Response.json({ jsonrpc: "2.0", id: 1, result }));
}

for (const [method, read] of [
  ["eth_chainId", () => getChainId(url)],
  ["eth_getTransactionCount", () => getPendingNonce(url, address)],
  ["eth_getBalance", () => getBalance(url, address)],
]) {
  test(`${method} rejects malformed quantities before numeric conversion`, async (t) => {
    for (const result of [true, ["0x539"], 1, null, "", "1", "0x", "0x01", "0xgg", " 0x1", `0x1${"0".repeat(64)}`]) {
      mockResult(t, result);
      await assert.rejects(read, { message: `${method} returned an invalid hex quantity` }, JSON.stringify(result));
      t.mock.restoreAll();
    }
  });
}

test("chain IDs and nonces must remain exact as numbers", async (t) => {
  mockResult(t, "0x1fffffffffffff");
  assert.equal(await getChainId(url), Number.MAX_SAFE_INTEGER);
  assert.equal(await getPendingNonce(url, address), Number.MAX_SAFE_INTEGER);
  t.mock.restoreAll();

  mockResult(t, "0x20000000000001");
  await assert.rejects(getChainId(url), /eth_chainId.*safe integer/);
  await assert.rejects(getPendingNonce(url, address), /eth_getTransactionCount.*safe integer/);
});

test("balances preserve the full uint256 range", async (t) => {
  mockResult(t, "0x0");
  assert.equal(await getBalance(url, address), 0n);
  t.mock.restoreAll();

  mockResult(t, `0x${"f".repeat(64)}`);
  assert.equal(await getBalance(url, address), (1n << 256n) - 1n);
});
