import { describe, expect, it } from "vitest";
import { listingsText, propertiesText, savedPropertiesText } from "@/lib/counts";

describe("conteos en palabras", () => {
  it("usa singular solo para 1", () => {
    expect(propertiesText(1)).toBe("1 propiedad");
    expect(propertiesText(2)).toBe("2 propiedades");
    expect(savedPropertiesText(1)).toBe("1 propiedad guardada");
    expect(savedPropertiesText(3)).toBe("3 propiedades guardadas");
    expect(listingsText(1)).toBe("1 publicación");
    expect(listingsText(5)).toBe("5 publicaciones");
  });

  it("nunca dice 1 propiedades ni 1 publicaciones", () => {
    for (const text of [propertiesText(1), savedPropertiesText(1), listingsText(1)]) {
      expect(text).not.toMatch(/^1 \S+s\b/);
    }
  });
});
