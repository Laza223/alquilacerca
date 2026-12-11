import { describe, expect, it } from "vitest";
import { isHeicFile, PHOTO_INPUT_ACCEPT, PLAN_B_TYPES } from "@/components/publish/image-format";

/** Cabecera mínima de un archivo HEIF: tamaño de la caja, "ftyp" y la marca. */
function heifHeader(brand: string): Uint8Array<ArrayBuffer> {
  return new Uint8Array([
    0,
    0,
    0,
    24,
    ...[..."ftyp"].map((c) => c.charCodeAt(0)),
    ...[...brand].map((c) => c.charCodeAt(0)),
  ]);
}

describe("isHeicFile", () => {
  it("reconoce el tipo y la extensión", async () => {
    expect(await isHeicFile(new Blob([], { type: "image/heic" }))).toBe(true);
    expect(await isHeicFile(new Blob([], { type: "image/HEIF" }))).toBe(true);
    expect(await isHeicFile(new File([], "IMG_0001.HEIC", { type: "" }))).toBe(true);
    expect(await isHeicFile(new File([], "foto.hif"))).toBe(true);
  });

  it("reconoce los primeros bytes cuando el sistema no dice qué es", async () => {
    expect(await isHeicFile(new File([heifHeader("heic")], "IMG_0001", { type: "" }))).toBe(true);
    expect(await isHeicFile(new File([heifHeader("mif1")], "IMG_0002", { type: "" }))).toBe(true);
  });

  it("no confunde un AVIF, un JPEG ni un archivo corto", async () => {
    expect(await isHeicFile(new File([heifHeader("avif")], "a.avif", { type: "image/avif" }))).toBe(
      false,
    );
    expect(
      await isHeicFile(
        new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])], "a.jpg", {
          type: "image/jpeg",
        }),
      ),
    ).toBe(false);
    expect(await isHeicFile(new Blob([new Uint8Array([1, 2, 3])]))).toBe(false);
  });
});

describe("formatos de foto", () => {
  it("el plan B acepta lo que el servidor sabe leer, y no HEIC ni SVG", () => {
    for (const type of [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/avif",
      "image/gif",
      "image/tiff",
    ]) {
      expect(PLAN_B_TYPES.has(type), type).toBe(true);
    }
    expect(PLAN_B_TYPES.has("image/heic")).toBe(false);
    expect(PLAN_B_TYPES.has("image/svg+xml")).toBe(false);
  });

  it("el selector deja elegir cualquier imagen y las extensiones sin tipo", () => {
    expect(PHOTO_INPUT_ACCEPT).toContain("image/*");
    for (const extension of [".heic", ".heif", ".avif", ".tiff"]) {
      expect(PHOTO_INPUT_ACCEPT).toContain(extension);
    }
  });
});
