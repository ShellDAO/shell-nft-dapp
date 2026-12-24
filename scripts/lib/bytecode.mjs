export function parseBytecode(value) {
  const text = value.trim();
  return /^0x(?:[0-9a-fA-F]{2})+$/.test(text) ? text : null;
}
