import { readFile } from "node:fs/promises";
import path from "node:path";
import { decryptKeystore } from "shell-sdk";
import { repoRoot } from "./paths.mjs";
import { rpcRequest } from "./rpc.mjs";

export async function loadSigner(config) {
  if (!config.keystorePassword) {
    throw new Error("SHELL_KEYSTORE_PASSWORD is required");
  }
  const keystorePath = path.isAbsolute(config.keystorePath)
    ? config.keystorePath
    : path.join(repoRoot, config.keystorePath);
  const keystore = JSON.parse(await readFile(keystorePath, "utf8"));
  return decryptKeystore(keystore, config.keystorePassword);
}

async function readQuantity(rpcUrl, method, params) {
  const result = await rpcRequest(rpcUrl, method, params);
  // Shell returns unpadded hexadecimal quantities, at most 256 bits for balances.
  if (typeof result !== "string" || !/^0x(?:0|[1-9a-fA-F][0-9a-fA-F]{0,63})$/.test(result)) {
    throw new Error(`${method} returned an invalid hex quantity`);
  }
  return BigInt(result);
}

async function readSafeNumber(rpcUrl, method, params) {
  const quantity = await readQuantity(rpcUrl, method, params);
  if (quantity > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error(`${method} returned a value outside the safe integer range`);
  }
  return Number(quantity);
}

export async function getPendingNonce(rpcUrl, address) {
  return readSafeNumber(rpcUrl, "eth_getTransactionCount", [address, "pending"]);
}

export async function getBalance(rpcUrl, address) {
  return readQuantity(rpcUrl, "eth_getBalance", [address, "latest"]);
}

export async function getChainId(rpcUrl) {
  return readSafeNumber(rpcUrl, "eth_chainId", []);
}
