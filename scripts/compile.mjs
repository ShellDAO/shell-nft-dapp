import { readFile, realpath } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { compileSolidity, saveContractArtifact } from "shell-sdk/contracts/compiler";
import { artifactPath, contractPath } from "./lib/paths.mjs";

export async function compileShellNft({ write = true, outputPath = artifactPath } = {}) {
  const artifact = await compileSolidity({
    sources: [{ path: "contracts/ShellNft.sol", content: await readFile(contractPath, "utf8") }],
    contractName: "ShellNft",
    evmVersion: "cancun",
  });
  if (write) {
    await saveContractArtifact(outputPath, artifact);
  }
  return artifact;
}

// On Node 20, argv can retain a symlink that the module loader resolved.
async function isMain() {
  if (import.meta.main !== undefined) return import.meta.main;
  const entry = process.argv[1];
  if (!entry) return false;
  const filename = fileURLToPath(import.meta.url);
  return entry === filename || (await realpath(entry).catch(() => undefined)) === filename;
}

if (await isMain()) {
  const artifact = await compileShellNft();
  console.log(`compiled ${artifactPath}`);
  console.log(`contract=${artifact.contractName} bytecode=${(artifact.bytecode.length - 2) / 2} bytes`);
}
