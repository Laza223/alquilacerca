import { describe, expect, it } from "vitest";
import { COMPRESS_MAX_SIDE, fitInside } from "@/components/publish/image-size";

describe("fitInside (compresión en el celular)", () => {
  it("achica una foto horizontal grande a 1600 de lado largo sin deformarla", () => {
    expect(fitInside(4032, 3024)).toEqual({ width: COMPRESS_MAX_SIDE, height: 1200 });
  });

  it("achica una foto vertical por el alto", () => {
    expect(fitInside(3024, 4032)).toEqual({ width: 1200, height: COMPRESS_MAX_SIDE });
  });

  it("no agranda una foto chica", () => {
    expect(fitInside(800, 600)).toEqual({ width: 800, height: 600 });
  });

  it("nunca devuelve un lado en cero", () => {
    expect(fitInside(10_000, 3)).toEqual({ width: 1600, height: 1 });
  });

  it("rechaza medidas inválidas", () => {
    expect(() => fitInside(0, 100)).toThrow();
  });
});
