import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFile, cp, mkdir, mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { repoRoot } from "../scripts/lib/paths.mjs";

test("read CLI runs from a path with spaces but stays idle on import", async (t) => {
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

  const direct = spawnSync(process.execPath, ["scripts/read.mjs", "1"], options);
  assert.equal(direct.status, 1, direct.stderr);
  assert.match(direct.stderr, /SHELL_CHAIN_ID must be a positive decimal integer/);
});

test("read CLI rejects an explicit empty token ID but allows omission", () => {
  const options = {
    cwd: repoRoot,
    encoding: "utf8",
    env: { ...process.env, SHELL_CHAIN_ID: "invalid" },
  };
  const empty = spawnSync(process.execPath, ["scripts/read.mjs", ""], options);
  assert.equal(empty.status, 1, empty.stderr);
  assert.match(empty.stderr, /tokenId must be a non-negative decimal integer/);

  // An omitted ID should pass token validation and reach configuration.
  const omitted = spawnSync(process.execPath, ["scripts/read.mjs"], options);
  assert.equal(omitted.status, 1, omitted.stderr);
  assert.match(omitted.stderr, /SHELL_CHAIN_ID must be a positive decimal integer/);
});
