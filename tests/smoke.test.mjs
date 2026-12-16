import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cp, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { repoRoot } from "../scripts/lib/paths.mjs";

test("smoke rejects an existing contract override before deployment", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "shell-nft-smoke-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await cp(join(repoRoot, "scripts"), join(root, "scripts"), { recursive: true });
  await symlink(join(repoRoot, "node_modules"), join(root, "node_modules"), "junction");
  await writeFile(join(root, ".env"), `SHELL_NFT_CONTRACT=0x${"33".repeat(32)}\n`);
  await writeFile(
    join(root, "scripts/deploy.mjs"),
    'export function deployShellNft() { console.log("deployment stub reached"); process.exit(0); }',
  );

  const run = (env) => spawnSync(process.execPath, ["scripts/smoke.mjs"], {
    cwd: root, encoding: "utf8", env,
  });
  const blocked = run({});
  assert.equal(blocked.status, 1);
  assert.match(blocked.stderr, /SHELL_NFT_CONTRACT must be empty/);

  const cleared = run({ SHELL_NFT_CONTRACT: "" });
  assert.equal(cleared.status, 0, cleared.stderr);
  assert.match(cleared.stdout, /deployment stub reached/);
});
