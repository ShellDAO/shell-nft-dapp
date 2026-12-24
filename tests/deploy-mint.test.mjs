import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cp, mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { repoRoot } from "../scripts/lib/paths.mjs";

for (const command of ["deploy", "mint", "smoke"]) {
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

for (const command of ["deploy", "mint", "smoke"]) {
  test(`${command} CLI handles help and rejects unexpected arguments before configuration`, () => {
    const run = (...args) => spawnSync(process.execPath, [`scripts/${command}.mjs`, ...args], {
      cwd: repoRoot, encoding: "utf8", env: { SHELL_CHAIN_ID: "invalid" },
    });

    for (const flag of ["--help", "-h"]) {
      const help = run(flag);
      assert.equal(help.status, 0, help.stderr);
      assert.match(help.stdout, new RegExp(`Usage: npm run ${command}`));
    }

    const dryRun = spawnSync(process.execPath, [`scripts/${command}.mjs`], {
      cwd: repoRoot, encoding: "utf8", env: { SHELL_CHAIN_ID: "invalid", npm_config_dry_run: "true" },
    });
    assert.equal(dryRun.status, 1);
    assert.match(dryRun.stderr, /does not support --dry-run/);

    const positional = command === "mint" ? ["ipfs://example/token.json"] : [];
    for (const args of [["--dry-run"], [...positional, "extra"]]) {
      const rejected = run(...args);
      assert.equal(rejected.status, 1);
      assert.match(rejected.stderr, new RegExp(`Usage: npm run ${command}`));
      assert.doesNotMatch(rejected.stderr, /SHELL_CHAIN_ID/);
    }

    const valid = run(...positional);
    assert.match(valid.stderr, /SHELL_CHAIN_ID must be a positive decimal integer/);
  });
}

test("mint CLI rejects an explicit empty URI but permits the default when omitted", () => {
  const mint = (...args) => spawnSync(process.execPath, ["scripts/mint.mjs", ...args], {
    cwd: repoRoot, encoding: "utf8", env: { SHELL_CHAIN_ID: "invalid" },
  });

  const empty = mint("");
  assert.equal(empty.status, 1);
  assert.match(empty.stderr, /Token URI must not be empty/);
  assert.doesNotMatch(empty.stderr, /SHELL_CHAIN_ID/);

  const omitted = mint();
  assert.equal(omitted.status, 1);
  assert.match(omitted.stderr, /SHELL_CHAIN_ID must be a positive decimal integer/);
});

test("mint CLI validates the contract address before requiring the keystore password", () => {
  const mint = (address) => spawnSync(process.execPath, ["scripts/mint.mjs"], {
    cwd: repoRoot,
    encoding: "utf8",
    env: { SHELL_CHAIN_ID: "1337", SHELL_NFT_CONTRACT: address, SHELL_KEYSTORE_PASSWORD: "" },
  });

  const invalid = mint(`0x${"11".repeat(20)}`);
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /SHELL_NFT_CONTRACT must be a 32-byte Shell hex value/);
  assert.doesNotMatch(invalid.stderr, /SHELL_KEYSTORE_PASSWORD/);

  const valid = mint(`0x${"11".repeat(32)}`);
  assert.equal(valid.status, 1);
  assert.match(valid.stderr, /SHELL_KEYSTORE_PASSWORD is required/);
});
