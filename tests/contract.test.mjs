import assert from "node:assert/strict";
import test from "node:test";
import {
  assertShellAddress,
  decodeOwnerOf,
  decodeTokenUri,
  decodeTotalSupply,
  encodeMint,
  encodeOwnerOf,
  encodeTokenUri,
  encodeTotalSupply,
  parseTokenId,
} from "../scripts/lib/contract.mjs";

const owner = `0x${"11".repeat(32)}`;

test("Shell address ABI values must be 32-byte hex at the SDK boundary", () => {
  assert.equal(assertShellAddress(owner), owner);
  assert.throws(() => assertShellAddress(`0x${"11".repeat(20)}`), /32-byte Shell/);
});

test("ABI helpers encode Shell NFT calls", () => {
  assert.match(encodeMint(owner, "ipfs://example/1.json"), /^0x/);
  assert.match(encodeOwnerOf(1n), /^0x/);
  assert.match(encodeOwnerOf("42"), /^0x/);
  assert.match(encodeTokenUri(1n), /^0x/);
  assert.match(encodeTotalSupply(), /^0x/);
});

test("parseTokenId accepts non-negative decimal ids only", () => {
  assert.equal(parseTokenId(0n), 0n);
  assert.equal(parseTokenId(" 42 "), 42n);
  assert.throws(() => parseTokenId(""), /non-negative decimal integer/);
  for (const input of ["   ", "0x2", "01"]) {
    assert.throws(() => parseTokenId(input, "Token ID"), /Token ID must be a non-negative decimal integer/);
  }
  assert.throws(() => parseTokenId("-1"), /non-negative decimal integer/);
  assert.throws(() => parseTokenId("1.5"), /non-negative decimal integer/);
  assert.throws(() => parseTokenId(-1n), /non-negative integer/);
});

test("parseTokenId rejects arrays and objects that stringify to decimal IDs", () => {
  const rounded = JSON.parse("[9007199254740993]");
  for (const input of [rounded, ["42"], { toString: () => "42" }]) {
    assert.throws(() => parseTokenId(input, "Token ID"), /Token ID must be a decimal string, number, or bigint/);
  }
  assert.throws(() => encodeOwnerOf(rounded), TypeError);
  assert.throws(() => encodeTokenUri(rounded), TypeError);
});

test("parseTokenId requires exact inputs above the safe number range", () => {
  const exact = 9007199254740993n;
  const rounded = Number(exact);
  assert.equal(parseTokenId(Number.MAX_SAFE_INTEGER), BigInt(Number.MAX_SAFE_INTEGER));
  assert.equal(parseTokenId(exact.toString()), exact);
  assert.equal(encodeOwnerOf(exact), encodeOwnerOf(exact.toString()));
  assert.throws(() => parseTokenId(rounded, "id"), /id must be a safe integer/);
  assert.throws(() => encodeOwnerOf(rounded), /tokenId must be a safe integer/);
  assert.throws(() => encodeTokenUri(rounded), /tokenId must be a safe integer/);
});

test("parseTokenId enforces the uint256 limit for bigint and decimal inputs", () => {
  const limit = 2n ** 256n;
  const max = limit - 1n;
  assert.equal(parseTokenId(max), max);
  assert.equal(parseTokenId(max.toString()), max);
  assert.throws(() => parseTokenId(limit), /tokenId must fit in uint256/);
  assert.throws(() => parseTokenId(limit.toString(), "id"), /id must fit in uint256/);
});

test("ABI helpers reject malformed token ids before encoding", () => {
  assert.throws(() => encodeOwnerOf(""), /tokenId/);
  assert.throws(() => encodeTokenUri("-1"), /tokenId/);
});

test("ABI helpers decode Shell NFT read results", () => {
  assert.equal(decodeTotalSupply("0x0000000000000000000000000000000000000000000000000000000000000001"), 1n);
  assert.equal(decodeOwnerOf(owner), owner);
  const encodedString = "0x0000000000000000000000000000000000000000000000000000000000000020"
    + "0000000000000000000000000000000000000000000000000000000000000015"
    + "697066733a2f2f6578616d706c652f312e6a736f6e0000000000000000000000";
  assert.equal(decodeTokenUri(encodedString), "ipfs://example/1.json");
});
