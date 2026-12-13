import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createR2Storage } from "@/modules/media/storage-r2";

/**
 * El `fetch` de Next, cuando recibe un `Request`, lo rearma con `request.body`, que es un stream:
 * el pedido sale sin `Content-Length` y R2 lo rechaza con 411. Acá se imita eso y el pedido va a un
 * servidor local, para mirar lo que llega de verdad.
 */
const realFetch = globalThis.fetch;
const received: { method?: string; length?: string; authorization?: string; bytes: number }[] = [];
let statuses: number[] = [];
let origin = "";

const server = http.createServer((request, response) => {
  let bytes = 0;
  request.on("data", (chunk: Buffer) => (bytes += chunk.length));
  request.on("end", () => {
    received.push({
      method: request.method,
      length: request.headers["content-length"],
      authorization: request.headers.authorization,
      bytes,
    });
    response.statusCode = statuses.shift() ?? 200;
    response.end();
  });
});

function fetchLikeNext(input: string | URL | Request, init?: RequestInit) {
  const url = new URL(input instanceof Request ? input.url : String(input));
  const local = `${origin}${url.pathname}${url.search}`;
  if (!(input instanceof Request)) return realFetch(local, init);
  return realFetch(local, {
    method: input.method,
    headers: input.headers,
    body: input.body,
    duplex: "half",
  } as RequestInit);
}

const storage = createR2Storage({
  accountId: "test-account",
  accessKeyId: "test-key",
  secretAccessKey: "test-secret",
  bucket: "test-bucket",
});

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
beforeEach(() => {
  received.length = 0;
  statuses = [];
  vi.stubGlobal("fetch", fetchLikeNext);
});
afterEach(() => vi.unstubAllGlobals());
afterAll(() => new Promise((resolve) => server.close(resolve)));

describe("R2: guardar un archivo desde el servidor", () => {
  const body = Buffer.alloc(4096, 7);

  it("manda el tamaño del archivo y el pedido firmado", async () => {
    await storage.put("photos/a/b", body, "image/jpeg");
    expect(received).toHaveLength(1);
    expect(received[0]).toMatchObject({ method: "PUT", length: "4096", bytes: 4096 });
    expect(received[0]!.authorization).toMatch(/^AWS4-HMAC-SHA256 /);
  });

  it("reintenta si R2 falla por un rato", async () => {
    statuses = [500, 429];
    await storage.put("photos/a/b", body, "image/jpeg");
    expect(received.map((request) => request.length)).toEqual(["4096", "4096", "4096"]);
  });

  it("deja de reintentar y avisa del error", async () => {
    statuses = [500, 500, 500, 500, 500, 500];
    await expect(storage.put("photos/a/b", body, "image/jpeg")).rejects.toThrow(
      "R2 PUT respondió 500",
    );
    expect(received).toHaveLength(4);
  });
});
