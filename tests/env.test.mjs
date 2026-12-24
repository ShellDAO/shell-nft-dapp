import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { parseChainId as parseBrowserChainId } from "../scripts/lib/chain-id.mjs";
import { loadDotEnv, parseChainId, readConfig } from "../scripts/lib/env.mjs";

test("loadDotEnv only supplies defaults for unset variables", async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "shell-nft-env-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const filePath = path.join(dir, ".env");
  await writeFile(filePath, "SHELL_CHAIN_ID=1337\nNFT_UNRELATED_SETTING=ignored\n");

  const original = process.env;
  t.after(() => {
    process.env = original;
  });
  process.env = { ...original };
  delete process.env.SHELL_CHAIN_ID;
  delete process.env.NFT_UNRELATED_SETTING;
  await loadDotEnv(filePath);
  assert.equal(process.env.SHELL_CHAIN_ID, "1337");
  assert.equal(process.env.NFT_UNRELATED_SETTING, undefined);

  process.env.SHELL_CHAIN_ID = "42";
  await loadDotEnv(filePath);
  assert.equal(process.env.SHELL_CHAIN_ID, "42");

  process.env.SHELL_CHAIN_ID = "";
  await loadDotEnv(filePath);
  assert.equal(process.env.SHELL_CHAIN_ID, "");
  assert.throws(() => parseChainId(process.env.SHELL_CHAIN_ID), /positive decimal integer/);
});

test("readConfig requires an HTTP RPC endpoint without echoing invalid URLs", async (t) => {
  const original = process.env;
  t.after(() => { process.env = original; });
  process.env = { ...original, SHELL_CHAIN_ID: "1337" };

  for (const url of ["", "invalid?key=private-marker", "ws://localhost:8545", "wss://example.org", "http://example.org"]) {
    process.env.SHELL_RPC_URL = url;
    await assert.rejects(readConfig(), (error) => {
      assert.match(error.message, /SHELL_RPC_URL/);
      assert.doesNotMatch(error.message, /private-marker/);
      return true;
    });
  }
  for (const url of ["http://127.0.0.1:8545", "https://example.org/rpc"]) {
    process.env.SHELL_RPC_URL = url;
    assert.equal((await readConfig()).rpcUrl, url);
  }
});

test("parseChainId accepts positive decimal chain ids", () => {
  assert.equal(parseChainId("1337"), 1337);
  assert.equal(parseChainId("  1  "), 1);
});

test("parseChainId rejects invalid chain id values", () => {
  assert.throws(() => parseChainId(""), /positive decimal integer/);
  assert.throws(() => parseChainId("0"), /positive decimal integer/);
  assert.throws(() => parseChainId("1.5"), /positive decimal integer/);
  assert.throws(() => parseChainId("abc"), /positive decimal integer/);
  assert.throws(() => parseChainId(String(Number.MAX_SAFE_INTEGER + 1)), /safe JavaScript integer/);
});

test("browser and CLI reject chain IDs that numeric coercion would silently convert", () => {
  for (const parse of [parseBrowserChainId, parseChainId]) {
    for (const input of ["001", "1e3", "0x10", "Infinity", "1.5"]) {
      assert.throws(() => parse(input), /positive decimal integer/);
    }
    assert.throws(() => parse("9007199254740993"), /safe JavaScript integer/);
    assert.equal(parse("9007199254740991"), Number.MAX_SAFE_INTEGER);
  }
});
