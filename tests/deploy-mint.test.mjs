import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cp, mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { repoRoot } from "../scripts/lib/paths.mjs";

for (const command of ["deploy", "mint"]) {
  test(`${command} CLI runs only on direct execution in a checkout with spaces`, async (t) => {
    const root = await mkdtemp(join(tmpdir(), "shell nft "));
    t.after(() => rm(root, { recursive: true, force: true }));
    await cp(join(repoRoot, "scripts"), join(root, "scripts"), { recursive: true });
    await symlink(join(repoRoot, "node_modules"), join(root, "node_modules"), "junction");

    // Stop at configuration validation, before loading a signer or contacting a node.
    const run = (...args) => spawnSync(process.execPath, args, {
      cwd: root, encoding: "utf8", env: { SHELL_CHAIN_ID: "invalid" },
    });
    const script = `./scripts/${command}.mjs`;
    const imported = run("--input-type=module", "-e", `import "${script}"`);
    assert.equal(imported.status, 0, imported.stderr);

    const direct = run(script);
    assert.equal(direct.status, 1, direct.stderr);
    assert.match(direct.stderr, /SHELL_CHAIN_ID must be a positive decimal integer/);
  });
}
