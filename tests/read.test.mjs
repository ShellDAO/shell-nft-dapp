import assert from "node:assert/strict";
import { execFile, spawnSync } from "node:child_process";
import { once } from "node:events";
import { copyFile, cp, mkdir, mkdtemp, rm, symlink } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import { encodeAbiParameters } from "viem";
import { encodeOwnerOf, encodeTokenUri, encodeTotalSupply } from "../scripts/lib/contract.mjs";
import { repoRoot } from "../scripts/lib/paths.mjs";

test("read CLI runs through direct and linked paths with spaces but stays idle on import", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "shell nft "));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, "scripts"));
  await copyFile(join(repoRoot, "scripts/read.mjs"), join(root, "scripts/read.mjs"));
  await cp(join(repoRoot, "scripts/lib"), join(root, "scripts/lib"), { recursive: true });
  await symlink(join(repoRoot, "node_modules"), join(root, "node_modules"), "junction");

  // Fail during configuration before the CLI can make an RPC request.
  const options = {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, SHELL_CHAIN_ID: "invalid" },
  };
  const imported = spawnSync(process.execPath, ["--input-type=module", "-e", 'import "./scripts/read.mjs"'], options);
  assert.equal(imported.status, 0, imported.stderr);

  await symlink(join(root, "scripts"), join(root, "linked scripts"), "junction");
  const linked = join("linked scripts", "read.mjs");
  for (const args of [["scripts/read.mjs"], [linked], ["--preserve-symlinks-main", linked]]) {
    const direct = spawnSync(process.execPath, [...args, "1"], options);
    assert.equal(direct.status, 1, direct.stderr);
    assert.match(direct.stderr, /SHELL_CHAIN_ID must be a positive decimal integer/);
  }
});

function runReadCli(...args) {
  // Invalid configuration catches any attempt to start a read without making RPC calls.
  return spawnSync(process.execPath, ["scripts/read.mjs", ...args], {
    cwd: repoRoot,
    encoding: "utf8",
    env: { ...process.env, SHELL_CHAIN_ID: "invalid" },
  });
}

test("read CLI shows help without loading configuration", () => {
  for (const flag of ["--help", "-h"]) {
    const result = runReadCli(flag);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Usage: npm run read/);
    assert.equal(result.stderr, "");
  }
});

test("read CLI rejects extra arguments before loading configuration", () => {
  for (const args of [["1", "2"], ["1", "--help"], ["-h", "1"]]) {
    const result = runReadCli(...args);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Usage: npm run read/);
    assert.doesNotMatch(result.stderr, /SHELL_CHAIN_ID/);
    assert.equal(result.stdout, "");
  }
});

test("read CLI rejects an explicit empty token ID but allows omission", () => {
  const empty = runReadCli("");
  assert.equal(empty.status, 1, empty.stderr);
  assert.match(empty.stderr, /tokenId must be a non-negative decimal integer/);

  // An omitted ID should pass token validation and reach configuration.
  const omitted = runReadCli();
  assert.equal(omitted.status, 1, omitted.stderr);
  assert.match(omitted.stderr, /SHELL_CHAIN_ID must be a positive decimal integer/);
});

test("read CLI preserves large token IDs in RPC calls and output", async (t) => {
  const tokenId = 9007199254740993n;
  const supply = tokenId + 2n;
  const contract = `0x${"22".repeat(32)}`;
  const owner = `0x${"ab".repeat(32)}`;
  const uri = "ipfs://example/large.json";
  const results = new Map([
    [encodeTotalSupply(), encodeAbiParameters([{ type: "uint256" }], [supply])],
    [encodeOwnerOf(tokenId), owner],
    [encodeTokenUri(tokenId), encodeAbiParameters([{ type: "string" }], [uri])],
  ]);

  const server = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const { id, method, params } = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    const call = params?.[0];
    const result = method === "eth_call" && call?.to === contract ? results.get(call.data) : undefined;
    if (result) results.delete(call.data);
    const payload = result ? { result } : { error: { code: -32602, message: "Unexpected NFT read" } };
    response.setHeader("content-type", "application/json");
    response.end(JSON.stringify({ jsonrpc: "2.0", id, ...payload }));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());

  const { stdout } = await promisify(execFile)(process.execPath, ["scripts/read.mjs", String(tokenId)], {
    cwd: repoRoot,
    timeout: 10000,
    env: {
      ...process.env,
      SHELL_RPC_URL: `http://127.0.0.1:${server.address().port}`,
      SHELL_CHAIN_ID: "1337",
      SHELL_NFT_CONTRACT: contract,
    },
  });
  assert.equal(results.size, 0, "expected all three NFT reads");
  assert.deepEqual(stdout.trim().split(/\r?\n/), [
    `contract: ${contract}`,
    `totalSupply: ${supply}`,
    `ownerOf(${tokenId}): ${owner}`,
    `tokenURI(${tokenId}): ${uri}`,
  ]);
});
