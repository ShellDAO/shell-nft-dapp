import { encodeFunctionData, decodeFunctionResult } from "shell-sdk/contracts";
import { maxUint256, parseAbi } from "viem";

export const shellNftAbi = parseAbi([
  "constructor(string name,string symbol)",
  "event TransferShell(bytes32 indexed from,bytes32 indexed to,uint256 indexed tokenId)",
  "function mint(bytes32 to,string uri) returns (uint256 tokenId)",
  "function ownerOf(uint256 tokenId) view returns (bytes32)",
  "function tokenURI(uint256 tokenId) view returns (string)",
  "function totalSupply() view returns (uint256)",
  "function name() view returns (string)",
  "function symbol() view returns (string)",
]);

export function assertShellAddress(value, fieldName = "value") {
  if (typeof value !== "string" || !/^0x[0-9a-fA-F]{64}$/.test(value)) {
    throw new Error(`${fieldName} must be a 32-byte Shell hex value (0x + 64 hex chars)`);
  }
  return value.toLowerCase();
}

export function parseTokenId(value, fieldName = "tokenId") {
  if (typeof value === "number" && !Number.isSafeInteger(value)) {
    throw new Error(`${fieldName} must be a safe integer when passed as a number. Use a decimal string or bigint for larger IDs.`);
  }
  let id = value;
  if (typeof id !== "bigint") {
    const text = String(value ?? "").trim();
    if (!/^(0|[1-9][0-9]*)$/.test(text)) {
      throw new Error(`${fieldName} must be a non-negative decimal integer`);
    }
    id = BigInt(text);
  }
  if (id < 0n) throw new Error(`${fieldName} must be a non-negative integer`);
  if (id > maxUint256) throw new Error(`${fieldName} must fit in uint256`);
  return id;
}

export function encodeMint(to, uri) {
  return encodeFunctionData({
    abi: shellNftAbi,
    functionName: "mint",
    args: [assertShellAddress(to, "to"), uri],
  });
}

export function encodeOwnerOf(tokenId) {
  return encodeFunctionData({
    abi: shellNftAbi,
    functionName: "ownerOf",
    args: [parseTokenId(tokenId)],
  });
}

export function encodeTokenUri(tokenId) {
  return encodeFunctionData({
    abi: shellNftAbi,
    functionName: "tokenURI",
    args: [parseTokenId(tokenId)],
  });
}

export function encodeTotalSupply() {
  return encodeFunctionData({
    abi: shellNftAbi,
    functionName: "totalSupply",
    args: [],
  });
}

export function decodeOwnerOf(data) {
  return decodeFunctionResult({ abi: shellNftAbi, functionName: "ownerOf", data });
}

export function decodeTokenUri(data) {
  return decodeFunctionResult({ abi: shellNftAbi, functionName: "tokenURI", data });
}

export function decodeTotalSupply(data) {
  return decodeFunctionResult({ abi: shellNftAbi, functionName: "totalSupply", data });
}
