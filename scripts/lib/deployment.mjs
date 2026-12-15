import { readFile } from "node:fs/promises";
import { assertShellAddress } from "./contract.mjs";
import { parseChainId } from "./env.mjs";
import { deploymentPath } from "./paths.mjs";

export async function resolveContractAddress(config, { filePath = deploymentPath } = {}) {
  if (config.contractAddress) {
    return assertShellAddress(config.contractAddress, "SHELL_NFT_CONTRACT");
  }

  let deployment;
  try {
    deployment = JSON.parse(await readFile(filePath, "utf8"));
  } catch (error) {
    if (error && error.code === "ENOENT") {
      throw new Error("SHELL_NFT_CONTRACT is required when no deployment file exists");
    }
    throw error;
  }

  if (!deployment || typeof deployment !== "object" || Array.isArray(deployment)) {
    throw new Error("deployment file must contain a JSON object");
  }

  if (Object.hasOwn(deployment, "chainId")) {
    if (typeof deployment.chainId !== "number" && typeof deployment.chainId !== "string") {
      throw new Error("deployment.chainId must be a positive decimal integer");
    }
    const chainId = parseChainId(deployment.chainId, "deployment.chainId");
    if (chainId !== config.chainId) {
      throw new Error(`deployment.chainId=${chainId} does not match SHELL_CHAIN_ID=${config.chainId}`);
    }
  }

  return assertShellAddress(deployment.contractAddress, "deployment.contractAddress");
}
