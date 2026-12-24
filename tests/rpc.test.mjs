import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import { rpcRequest } from "../scripts/lib/rpc.mjs";

async function withRpcServer(handler, run) {
  const server = http.createServer(handler);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const { port } = server.address();
    return await run(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test("rpcRequest returns JSON-RPC result", async () => {
  await withRpcServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    let result = null;
    if (body.method === "eth_chainId") result = "0x539";
    response.setHeader("content-type", "application/json");
    response.end(JSON.stringify({ jsonrpc: "2.0", id: body.id, result }));
  }, async (url) => {
    assert.equal(await rpcRequest(url, "eth_chainId", []), "0x539");
    assert.equal(await rpcRequest(url, "eth_getTransactionReceipt", ["0x" + "00".repeat(32)]), null);
  });
});

test("rpcRequest preserves the timeout when a response body stalls", async (t) => {
  const controller = new AbortController();
  const timeout = new DOMException("RPC deadline exceeded", "TimeoutError");
  t.mock.method(AbortSignal, "timeout", () => controller.signal);
  t.mock.method(globalThis, "fetch", async (_url, { signal }) => {
    assert.equal(signal, controller.signal);
    return {
      ok: true,
      async json() {
        controller.abort(timeout);
        throw new DOMException("Body read aborted", "AbortError");
      },
    };
  });

  await assert.rejects(rpcRequest("http://localhost", "eth_chainId", []), (error) => error === timeout);
});

test("rpcRequest cancels an unread error body and preserves the HTTP error if cleanup fails", async (t) => {
  let cancelled = false;
  const body = new ReadableStream({
    cancel() {
      cancelled = true;
      throw new Error("cleanup failed");
    },
  });
  t.mock.method(globalThis, "fetch", async () =>
    new Response(body, { status: 503, statusText: "Service Unavailable" }),
  );

  await assert.rejects(rpcRequest("http://localhost", "eth_chainId", []), {
    message: "rpc request failed: 503 Service Unavailable",
  });
  assert.equal(cancelled, true);
});

test("rpcRequest rejects non-JSON responses", async () => {
  await withRpcServer((_request, response) => {
    response.setHeader("content-type", "text/plain");
    response.end("not json");
  }, async (url) => {
    await assert.rejects(() => rpcRequest(url, "eth_chainId", []), /not valid JSON/);
  });
});

test("rpcRequest rejects malformed JSON-RPC objects", async () => {
  await withRpcServer((_request, response) => {
    response.setHeader("content-type", "application/json");
    response.end(JSON.stringify({ jsonrpc: "2.0", id: 1 }));
  }, async (url) => {
    await assert.rejects(() => rpcRequest(url, "eth_chainId", []), /missing result/);
  });
});

for (const [name, fields] of [
  ["a null error", { result: "0x539", error: null }],
  ["a null result", { result: null, error: { code: -32601, message: "Method not found" } }],
]) {
  test(`rpcRequest rejects conflicting result and error fields with ${name}`, async () => {
    await withRpcServer((_request, response) => {
      response.setHeader("content-type", "application/json");
      response.end(JSON.stringify({ jsonrpc: "2.0", id: 1, ...fields }));
    }, async (url) => {
      await assert.rejects(() => rpcRequest(url, "eth_chainId", []), /both result and error/);
    });
  });
}

for (const [error, expected] of [
  [{ code: -32601, message: "Method not found" }, "rpc error [-32601] Method not found"],
  [{}, "rpc error [unknown] unknown error"],
]) {
  test(`rpcRequest reports a matching error as ${expected}`, async () => {
    await withRpcServer((_request, response) => {
      response.setHeader("content-type", "application/json");
      response.end(JSON.stringify({ jsonrpc: "2.0", id: 1, error }));
    }, async (url) => {
      await assert.rejects(() => rpcRequest(url, "eth_chainId", []), { message: expected });
    });
  });
}

for (const [name, envelope, expected] of [
  ["missing version", { id: 1 }, /JSON-RPC version/],
  ["wrong version", { jsonrpc: "1.0", id: 1 }, /JSON-RPC version/],
  ["missing ID", { jsonrpc: "2.0" }, /response ID/],
  ["wrong ID", { jsonrpc: "2.0", id: 2 }, /response ID/],
  ["string ID for a numeric request", { jsonrpc: "2.0", id: "1" }, /response ID/],
]) {
  for (const payload of [{ result: "0x539" }, { error: { code: -32601, message: "Method not found" } }]) {
    const kind = "error" in payload ? "error" : "result";
    test(`rpcRequest rejects a JSON-RPC ${kind} with a ${name}`, async () => {
      await withRpcServer((_request, response) => {
        response.setHeader("content-type", "application/json");
        response.end(JSON.stringify({ ...envelope, ...payload }));
      }, async (url) => {
        await assert.rejects(() => rpcRequest(url, "eth_chainId", []), expected);
      });
    });
  }
}
