import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { decodeFunctionData } from "viem";
import { encodeMint } from "../scripts/lib/contract.mjs";
import { compileShellNft } from "../scripts/compile.mjs";
import { parseBytecode } from "../scripts/lib/bytecode.mjs";
import { repoRoot } from "../scripts/lib/paths.mjs";

test("compile CLI writes the artifact in a checkout with spaces only on direct execution", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "shell nft "));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const file of ["scripts/compile.mjs", "scripts/lib/paths.mjs", "contracts/ShellNft.sol"]) {
    await mkdir(join(root, dirname(file)), { recursive: true });
    await copyFile(join(repoRoot, file), join(root, file));
  }
  await symlink(join(repoRoot, "node_modules"), join(root, "node_modules"), "junction");

  const output = join(root, "artifacts/ShellNft.compiled.json");
  execFileSync(process.execPath, ["--input-type=module", "-e", 'import "./scripts/compile.mjs"'], { cwd: root });
  await assert.rejects(readFile(output), { code: "ENOENT" });

  execFileSync(process.execPath, ["scripts/compile.mjs"], { cwd: root });
  const artifact = JSON.parse(await readFile(output, "utf8"));
  assert.equal(artifact.contractName, "ShellNft");
  assert.match(artifact.bytecode, /^0x[0-9a-f]+$/i);

  await symlink(join(root, "scripts"), join(root, "linked scripts"), "junction");
  for (const flags of [[], ["--preserve-symlinks-main"]]) {
    await rm(output);
    execFileSync(process.execPath, [...flags, join("linked scripts", "compile.mjs")], { cwd: root });
    const linked = JSON.parse(await readFile(output, "utf8"));
    assert.equal(linked.bytecode, artifact.bytecode);
  }
});

test("deployment bytecode must contain complete hex bytes after 0x", () => {
  for (const value of ["", "   ", "0x", "0x0", "0xabc", "0x0G", "1234", "0x12 34"]) {
    assert.equal(parseBytecode(value), null, JSON.stringify(value));
  }
  assert.equal(parseBytecode(" 0x00aF\n"), "0x00aF");
});

test("compileShellNft returns ShellNft ABI and bytecode without writing", async () => {
  const artifact = await compileShellNft({ write: false });
  assert.equal(artifact.contractName, "ShellNft");
  assert.match(artifact.bytecode, /^0x[0-9a-f]+$/i);
  assert.ok(artifact.bytecode.length > 200);
  assert.equal(parseBytecode(artifact.bytecode), artifact.bytecode);
  const names = artifact.abi.map((entry) => entry.name).filter(Boolean);
  assert.ok(names.includes("mint"));
  assert.ok(names.includes("ownerOf"));
  assert.ok(names.includes("tokenURI"));
  assert.ok(names.includes("totalSupply"));
});

// Decode helper calldata with the compiled contract ABI, not the helper's own ABI.
test("mint calldata preserves high owner bytes at the compiled contract boundary", async () => {
  const artifact = await compileShellNft({ write: false });
  const owner = `0x${"ab".repeat(32)}`;
  const decoded = decodeFunctionData({ abi: artifact.abi, data: encodeMint(owner, "ipfs://nft/1") });
  assert.equal(decoded.functionName, "mint");
  assert.deepEqual(decoded.args, [owner, "ipfs://nft/1"]);
  assert.equal(artifact.abi.find((entry) => entry.name === "mint").inputs[0].type, "bytes32");
  assert.equal(artifact.abi.find((entry) => entry.name === "ownerOf").outputs[0].type, "bytes32");
});
