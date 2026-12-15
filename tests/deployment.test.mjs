import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { resolveContractAddress } from "../scripts/lib/deployment.mjs";

const contractAddress = `0x${"22".repeat(32)}`;

test("resolveContractAddress prefers configured contract address", async () => {
  const filePath = path.join(os.tmpdir(), "missing-shell-nft-deployment.json");

  assert.equal(
    await resolveContractAddress({ contractAddress }, { filePath }),
    contractAddress,
  );
});

test("resolveContractAddress reads and validates deployment files", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "shell-nft-deployment-"));
  const filePath = path.join(dir, "local.json");

  try {
    await writeFile(filePath, JSON.stringify({ contractAddress }), "utf8");

    assert.equal(
      await resolveContractAddress({ contractAddress: "", chainId: 1337 }, { filePath }),
      contractAddress,
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("resolveContractAddress refuses a saved address from a different chain", async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "shell-nft-chain-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const filePath = path.join(dir, "local.json");
  await writeFile(filePath, JSON.stringify({ chainId: 1337, contractAddress }), "utf8");

  assert.equal(await resolveContractAddress({ chainId: 1337 }, { filePath }), contractAddress);
  await assert.rejects(
    () => resolveContractAddress({ chainId: 1338 }, { filePath }),
    /deployment\.chainId=1337 does not match SHELL_CHAIN_ID=1338/,
  );

  await writeFile(filePath, JSON.stringify({ chainId: "1337", contractAddress }), "utf8");
  assert.equal(await resolveContractAddress({ chainId: 1337 }, { filePath }), contractAddress);

  const override = `0x${"33".repeat(32)}`;
  assert.equal(await resolveContractAddress({ chainId: 1338, contractAddress: override }, { filePath }), override);
});

test("resolveContractAddress validates a recorded chain ID before using the address", async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "shell-nft-chain-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const filePath = path.join(dir, "local.json");
  for (const chainId of [null, 0, [1337], "invalid", Number.MAX_SAFE_INTEGER + 1]) {
    await writeFile(filePath, JSON.stringify({ chainId, contractAddress }), "utf8");
    await assert.rejects(() => resolveContractAddress({ chainId: 1337 }, { filePath }), /deployment\.chainId/);
  }
});

test("resolveContractAddress rejects missing and malformed deployment addresses", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "shell-nft-deployment-"));
  const filePath = path.join(dir, "local.json");

  try {
    await assert.rejects(
      () => resolveContractAddress({ contractAddress: "" }, { filePath }),
      /SHELL_NFT_CONTRACT is required/,
    );

    await writeFile(filePath, JSON.stringify({ contractAddress: "0x1234" }), "utf8");
    await assert.rejects(
      () => resolveContractAddress({ contractAddress: "" }, { filePath }),
      /deployment\.contractAddress must be a 32-byte Shell hex value/,
    );

    await writeFile(filePath, JSON.stringify([]), "utf8");
    await assert.rejects(
      () => resolveContractAddress({ contractAddress: "" }, { filePath }),
      /deployment file must contain a JSON object/,
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
