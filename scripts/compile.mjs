import { readFile } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { pathToFileURL } from "node:url";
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

// Node 20 has no import.meta.main. Compare module URLs using Node's ESM resolver.
function isMain() {
  if (import.meta.main !== undefined) return import.meta.main;
  const entry = process.argv[1];
  if (!entry || !isAbsolute(entry)) return false;
  const url = pathToFileURL(entry).href;
  return url === import.meta.url || import.meta.resolve(url) === import.meta.url;
}

if (isMain()) {
  const artifact = await compileShellNft();
  console.log(`compiled ${artifactPath}`);
  console.log(`contract=${artifact.contractName} bytecode=${(artifact.bytecode.length - 2) / 2} bytes`);
}
