import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isCurrentVersion,
  redirectToCurrent,
  SHARE_IMAGE_CACHE,
  shareImageHeaders,
} from "@/app/og/headers";
import { queueIndexNow } from "@/modules/listings/indexnow";

describe("caché de las imágenes para compartir", () => {
  it("la vigente vive un día, así una baja deja de verse en menos de 24 horas", () => {
    const headers = new Headers(shareImageHeaders("fresh"));
    expect(headers.get("content-type")).toBe("image/jpeg");
    expect(headers.get("cache-control")).toContain("s-maxage=86400");
    expect(headers.get("cache-control")).not.toContain("immutable");
    expect(headers.get("cache-control")).not.toContain("31536000");
  });

  it("una incompleta (sin la portada que tenía) vive cinco minutos", () => {
    expect(new Headers(shareImageHeaders("short")).get("cache-control")).toBe(
      SHARE_IMAGE_CACHE.short,
    );
  });

  it("una versión vieja o inventada redirige a la vigente sin armar la imagen", () => {
    const response = redirectToCurrent(
      new Request("https://alquilacerca.com/og/propiedad/1042?v=viejo"),
      "/og/propiedad/1042?v=nuevo",
    );
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(
      "https://alquilacerca.com/og/propiedad/1042?v=nuevo",
    );
    expect(response.headers.get("cache-control")).toBe(SHARE_IMAGE_CACHE.short);
  });
});

describe("versión vigente de una imagen", () => {
  const request = (query: string) =>
    new Request(`https://alquilacerca.com/og/propiedad/1042${query}`);

  it("solo cuenta la dirección exacta: la versión y nada más", () => {
    expect(isCurrentVersion(request("?v=abc"), "abc")).toBe(true);
    expect(isCurrentVersion(request("?v=viejo"), "abc")).toBe(false);
    expect(isCurrentVersion(request(""), "abc")).toBe(false);
    expect(isCurrentVersion(request("?v=abc&n=1"), "abc")).toBe(false);
    expect(isCurrentVersion(request("?n=1&v=abc"), "abc")).toBe(false);
    expect(isCurrentVersion(request("?v=abc&v=abc"), "abc")).toBe(false);
  });
});

describe("aviso a IndexNow", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("fuera de un pedido no tira: nunca hace fallar la acción que cambió el aviso", () => {
    vi.stubEnv("SITE_INDEXABLE", "true");
    expect(() => {
      queueIndexNow(1);
      queueIndexNow(2);
    }).not.toThrow();
  });

  it("con el sitio cerrado a los buscadores no hace nada", () => {
    vi.stubEnv("SITE_INDEXABLE", "");
    expect(() => queueIndexNow(1)).not.toThrow();
  });
});
