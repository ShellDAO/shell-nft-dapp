import { validateRpcUrl } from "shell-sdk";

export function isValidHttpRpcUrl(value) {
  try {
    validateRpcUrl(value);
    // The SDK also accepts WebSocket URLs, but the app and scripts use rpcHttpUrl.
    const { protocol } = new URL(value);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}
