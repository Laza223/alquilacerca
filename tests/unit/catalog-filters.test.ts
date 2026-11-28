import { describe, expect, it } from "vitest";
import {
  buildCatalogUrl,
  countExtraFilters,
  filtersToSearchParams,
  hasExtraFilters,
  parseCatalogFilters,
  parseCodeInput,
  zonePath,
} from "@/modules/listings/filters";

describe("parseCatalogFilters", () => {
  it("sin parámetros: provincia por defecto, orden recientes, página 1", () => {
    expect(parseCatalogFilters({})).toEqual({
      provinceSlug: "buenos-aires",
      sort: "recientes",
      page: 1,
    });
  });

  it("lee todos los filtros en español", () => {
    const filters = parseCatalogFilters({
      localidad: "Luján",
      barrio: "centro",
      tipo: "departamentos",
      moneda: "usd",
      precio_min: "300",
      precio_max: "900",
      ambientes: "2",
      mascotas: "1",
      sin_expensas: "1",
      garantia: ["caucion", "recibo", "inventada"],
      cochera: "1",
      orden: "menor-precio",
      pagina: "3",
    });
    expect(filters).toEqual({
      provinceSlug: "buenos-aires",
      localitySlug: "lujan",
      neighborhoodSlug: "centro",
      propertyType: "apartment",
      currency: "USD",
      priceMin: 300,
      priceMax: 900,
      minRooms: 2,
      pets: true,
      noExpenses: true,
      guarantees: ["payslip", "surety_insurance"],
      garage: true,
      sort: "menor-precio",
      page: 3,
    });
  });

  it("descarta lo inválido sin romper", () => {
    const filters = parseCatalogFilters({
      tipo: "castillos",
      precio_min: "-5",
      ambientes: "9",
      pagina: "0",
      orden: "al-azar",
      moneda: "eur",
    });
    expect(filters).toEqual({ provinceSlug: "buenos-aires", sort: "recientes", page: 1 });
  });

  it("precio sin moneda es en pesos, y un rango al revés se da vuelta", () => {
    const filters = parseCatalogFilters({ precio_min: "500.000", precio_max: "200000" });
    expect(filters).toMatchObject({ currency: "ARS", priceMin: 200000 });
    expect(parseCatalogFilters({ precio_min: "500000", precio_max: "200000" })).toMatchObject({
      priceMin: 200000,
      priceMax: 500000,
    });
  });

  it("locales y oficinas: sin ambientes ni mascotas, con superficie", () => {
    const shop = parseCatalogFilters({
      tipo: "locales",
      ambientes: "2",
      mascotas: "1",
      superficie_min: "40",
    });
    expect(shop.minRooms).toBeUndefined();
    expect(shop.pets).toBeUndefined();
    expect(shop.minArea).toBe(40);
    const home = parseCatalogFilters({ tipo: "casas", superficie_min: "40" });
    expect(home.minArea).toBeUndefined();
  });

  it("los tramos de la dirección mandan sobre los parámetros", () => {
    const filters = parseCatalogFilters(
      { localidad: "pilar", tipo: "casas" },
      { localitySlug: "lujan", propertyType: "apartment" },
    );
    expect(filters).toMatchObject({ localitySlug: "lujan", propertyType: "apartment" });
  });

  it("un barrio sin localidad no cuenta", () => {
    expect(parseCatalogFilters({ barrio: "centro" }).neighborhoodSlug).toBeUndefined();
  });
});

describe("buildCatalogUrl", () => {
  it("con localidad va a la página de zona", () => {
    const filters = parseCatalogFilters({
      localidad: "lujan",
      barrio: "centro",
      tipo: "departamentos",
      mascotas: "1",
      pagina: "2",
    });
    expect(buildCatalogUrl(filters)).toBe(
      "/buenos-aires/lujan/centro/departamentos?mascotas=1&pagina=2",
    );
  });

  it("sin localidad va a /buscar con todo como parámetro", () => {
    expect(buildCatalogUrl(parseCatalogFilters({ tipo: "casas", cochera: "1" }))).toBe(
      "/buscar?tipo=casas&cochera=1",
    );
    expect(buildCatalogUrl(parseCatalogFilters({}))).toBe("/buscar");
  });

  it("ida y vuelta: escribir y volver a leer da los mismos filtros", () => {
    const original = parseCatalogFilters({
      tipo: "ph",
      moneda: "ars",
      precio_max: "450000",
      garantia: ["garante", "a-convenir"],
      sin_expensas: "1",
      orden: "mayor-precio",
      pagina: "4",
    });
    const params = filtersToSearchParams(original, { includeZone: true });
    const record: Record<string, string[]> = {};
    for (const key of new Set(params.keys())) record[key] = params.getAll(key);
    expect(parseCatalogFilters(record)).toEqual(original);
  });

  it("zonePath arma la canónica sin filtros", () => {
    expect(zonePath({ provinceSlug: "buenos-aires" })).toBeNull();
    expect(
      zonePath({ provinceSlug: "buenos-aires", localitySlug: "pilar", propertyType: "office" }),
    ).toBe("/buenos-aires/pilar/oficinas");
  });

  it("cuenta los filtros extra", () => {
    const filters = parseCatalogFilters({
      localidad: "lujan",
      precio_min: "1",
      precio_max: "2",
      mascotas: "1",
    });
    expect(hasExtraFilters(filters)).toBe(true);
    expect(countExtraFilters(filters)).toBe(2);
    expect(hasExtraFilters(parseCatalogFilters({ localidad: "lujan", tipo: "casas" }))).toBe(false);
  });
});

describe("parseCodeInput", () => {
  it.each([
    ["1042", 1042],
    ["#1042", 1042],
    ["AC-1042 ", 1042],
    ["", null],
    ["abc", null],
    ["0", null],
    [undefined, null],
  ])("%s → %s", (input, expected) => {
    expect(parseCodeInput(input)).toBe(expected);
  });
});
