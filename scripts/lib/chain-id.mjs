export function parseChainId(value, fieldName = "SHELL_CHAIN_ID") {
  const text = String(value ?? "").trim();
  if (!/^[1-9][0-9]*$/.test(text)) {
    throw new Error(`${fieldName} must be a positive decimal integer`);
  }
  const chainId = Number(text);
  if (!Number.isSafeInteger(chainId)) {
    throw new Error(`${fieldName} must be a safe JavaScript integer`);
  }
  return chainId;
}
