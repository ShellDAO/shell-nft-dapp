export async function rpcRequest(url, method, params) {
  const request = { jsonrpc: "2.0", id: 1, method, params };
  const signal = AbortSignal.timeout(30_000);
  const response = await fetch(url, {
    signal,
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(request),
  });
  if (!response.ok) {
    // Release the unread stream without delaying or masking the HTTP error.
    void response.body?.cancel().catch(() => {});
    throw new Error(`rpc request failed: ${response.status} ${response.statusText}`);
  }
  let body;
  try {
    body = await response.json();
  } catch {
    signal.throwIfAborted();
    throw new Error("rpc response was not valid JSON");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new Error("rpc response must be a JSON-RPC object");
  }
  if (Object.hasOwn(body, "result") && Object.hasOwn(body, "error")) {
    throw new Error("rpc response contains both result and error");
  }
  if (body.jsonrpc !== request.jsonrpc) {
    throw new Error("rpc response has a missing or incorrect JSON-RPC version");
  }
  if (body.id !== request.id) {
    throw new Error("rpc response ID does not match the request");
  }
  if (body.error) {
    const code = body.error.code ?? "unknown";
    const message = body.error.message ?? "unknown error";
    throw new Error(`rpc error [${code}] ${message}`);
  }
  if (!Object.hasOwn(body, "result")) {
    throw new Error("rpc response missing result");
  }
  return body.result;
}
