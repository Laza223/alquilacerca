import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import {
  buildIndexNowRequest,
  INDEXNOW_ENDPOINT,
  INDEXNOW_KEY,
  submitToIndexNow,
} from "@/modules/listings/indexnow";

describe("IndexNow", () => {
  it("la clave cumple el protocolo y está publicada en la raíz con su mismo valor", () => {
    expect(INDEXNOW_KEY).toMatch(/^[a-zA-Z0-9-]{8,128}$/);
    expect(readFileSync(`public/${INDEXNOW_KEY}.txt`, "utf8").trim()).toBe(INDEXNOW_KEY);
  });

  it("arma direcciones absolutas del sitio, sin repetir", () => {
    expect(
      buildIndexNowRequest("https://alquilacerca.com", [
        "/propiedad/casa-lujan-1",
        "/propiedad/casa-lujan-1",
        "/propiedad/departamento-moreno-2",
      ]),
    ).toEqual({
      host: "alquilacerca.com",
      key: INDEXNOW_KEY,
      keyLocation: `https://alquilacerca.com/${INDEXNOW_KEY}.txt`,
      urlList: [
        "https://alquilacerca.com/propiedad/casa-lujan-1",
        "https://alquilacerca.com/propiedad/departamento-moreno-2",
      ],
    });
  });

  it("no manda nada sin direcciones ni desde un sitio que no es público por https", () => {
    expect(buildIndexNowRequest("https://alquilacerca.com", [])).toBeNull();
    expect(buildIndexNowRequest("http://localhost:3000", ["/propiedad/x-1"])).toBeNull();
  });

  it("envía un POST con JSON al punto de IndexNow y devuelve el estado", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => new Response(null, { status: 202 }));
    const body = buildIndexNowRequest("https://alquilacerca.com", ["/propiedad/x-1"]);
    if (!body) throw new Error("sin envío");
    expect(await submitToIndexNow(body, fetchImpl)).toBe(202);
    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    if (!init) throw new Error("no se llamó a fetch");
    expect(url).toBe(INDEXNOW_ENDPOINT);
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("content-type")).toContain("application/json");
    expect(JSON.parse(String(init.body))).toEqual(body);
  });
});
