import { describe, expect, it } from "vitest";
import {
  isReservedNeighborhoodSlug,
  listingPath,
  localityPath,
  neighborhoodTypePath,
  parseListingCode,
  propertyTypePath,
  slugify,
} from "@/lib/slugs";

describe("slugify", () => {
  it.each([
    ["Jáuregui", "jauregui"],
    ["General Rodríguez", "general-rodriguez"],
    ["Open Door", "open-door"],
    ["Buenos Aires", "buenos-aires"],
    ["  Ñandú  Sur ", "nandu-sur"],
    ["Depto. 2 amb. — Centro", "depto-2-amb-centro"],
  ])("%j → %j", (input, expected) => {
    expect(slugify(input)).toBe(expected);
  });
});

describe("direcciones", () => {
  it("arma la de una localidad", () => {
    expect(localityPath("buenos-aires", "lujan")).toBe("/buenos-aires/lujan");
  });

  it("arma la de un tipo dentro de la localidad", () => {
    expect(propertyTypePath("buenos-aires", "lujan", "apartment")).toBe(
      "/buenos-aires/lujan/departamentos",
    );
  });

  it("arma la de un tipo dentro de un barrio", () => {
    expect(neighborhoodTypePath("buenos-aires", "lujan", "centro", "house")).toBe(
      "/buenos-aires/lujan/centro/casas",
    );
  });

  it("arma la de una ficha y lee su código", () => {
    const path = listingPath("Departamento 2 ambientes en Centro, Luján", 1001);
    expect(path).toBe("/propiedad/departamento-2-ambientes-en-centro-lujan-1001");
    expect(parseListingCode(path.split("/").pop() ?? "")).toBe(1001);
  });

  it("devuelve null si la dirección de ficha no trae código", () => {
    expect(parseListingCode("departamento-centro")).toBeNull();
  });
});

describe("slugs reservados", () => {
  it("un barrio no puede llamarse como un tipo", () => {
    for (const slug of ["departamentos", "casas", "ph", "habitaciones", "locales", "oficinas"]) {
      expect(isReservedNeighborhoodSlug(slug)).toBe(true);
    }
    expect(isReservedNeighborhoodSlug("centro")).toBe(false);
  });
});
