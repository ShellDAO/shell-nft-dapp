import { createShellProvider } from "shell-sdk";
import { readContract } from "shell-sdk/contracts";
import { parseTokenId, shellNftAbi } from "./lib/contract.mjs";
import { resolveContractAddress } from "./lib/deployment.mjs";
import { readConfig } from "./lib/env.mjs";
import { isMain } from "./lib/paths.mjs";

export async function readShellNft({ tokenId = 1n } = {}) {
  const config = await readConfig();
  const contractAddress = await resolveContractAddress(config);
  const provider = createShellProvider({ rpcHttpUrl: config.rpcUrl });
  const parsedTokenId = parseTokenId(tokenId);
  const totalSupply = await readContract({
    provider,
    address: contractAddress,
    abi: shellNftAbi,
    functionName: "totalSupply",
  });
  const owner = await readContract({
    provider,
    address: contractAddress,
    abi: shellNftAbi,
    functionName: "ownerOf",
    args: [parsedTokenId],
  });
  const tokenUri = await readContract({
    provider,
    address: contractAddress,
    abi: shellNftAbi,
    functionName: "tokenURI",
    args: [parsedTokenId],
  });
  return { contractAddress, tokenId: parsedTokenId, totalSupply, owner, tokenUri };
}

async function main(args) {
  const usage = "Usage: npm run read [-- <token-id>]";
  if (args.length > 1) {
    console.error(`Expected at most one token ID. ${usage}`);
    process.exitCode = 1;
    return;
  }
  if (args[0] === "--help" || args[0] === "-h") {
    console.log(usage);
    return;
  }
  const tokenId = parseTokenId(args[0] ?? "1");
  const result = await readShellNft({ tokenId });
  console.log(`contract: ${result.contractAddress}`);
  console.log(`totalSupply: ${result.totalSupply.toString()}`);
  console.log(`ownerOf(${result.tokenId}): ${result.owner}`);
  console.log(`tokenURI(${result.tokenId}): ${result.tokenUri}`);
}

if (isMain(import.meta)) await main(process.argv.slice(2));
