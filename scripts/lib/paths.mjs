import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const __filename = fileURLToPath(import.meta.url);
export const __dirname = path.dirname(__filename);
export const repoRoot = path.resolve(__dirname, "../..");
export const contractPath = path.join(repoRoot, "contracts", "ShellNft.sol");
export const artifactPath = path.join(repoRoot, "artifacts", "ShellNft.compiled.json");
export const deploymentPath = path.join(repoRoot, "deployments", "local.json");

// Node 20 has no import.meta.main. Compare module URLs using Node's ESM resolver.
export function isMain(meta) {
  if (meta.main !== undefined) return meta.main;
  const entry = process.argv[1];
  if (!entry || !path.isAbsolute(entry)) return false;
  const url = pathToFileURL(entry).href;
  return url === meta.url || meta.resolve(url) === meta.url;
}
