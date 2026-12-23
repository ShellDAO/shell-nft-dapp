import { maxUint256 } from "viem";

export function parseTokenId(value, fieldName = "tokenId") {
  if (typeof value === "number" && !Number.isSafeInteger(value)) {
    throw new Error(`${fieldName} must be a safe integer when passed as a number. Use a decimal string or bigint for larger IDs.`);
  }
  let id = value;
  if (typeof id !== "bigint") {
    if (typeof value !== "string" && typeof value !== "number") {
      throw new TypeError(`${fieldName} must be a decimal string, number, or bigint`);
    }
    const text = String(value).trim();
    if (!/^(0|[1-9][0-9]*)$/.test(text)) {
      throw new Error(`${fieldName} must be a non-negative decimal integer`);
    }
    id = BigInt(text);
  }
  if (id < 0n) throw new Error(`${fieldName} must be a non-negative integer`);
  if (id > maxUint256) throw new Error(`${fieldName} must fit in uint256`);
  return id;
}
