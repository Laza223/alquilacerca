/**
 * Barrios desde OpenStreetMap (M6, tarea 8): la consulta de Overpass y cómo se procesa una
 * respuesta grabada (tests/fixtures/osm/overpass-lujan.json).
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  buildNeighborhoodsFile,
  buildOverpassQuery,
  distanceM,
  neighborhoodsFileSchema,
  overpassResponseSchema,
  proposeNeighborhoods,
  renderNeighborhoodsMarkdown,
  OSM_ATTRIBUTION,
  type LocalityRef,
} from "@/modules/geo/osm";

const LUJAN: LocalityRef = {
  slug: "lujan",
  name: "Luján",
  center: { lat: -34.5661734, lng: -59.1152598 },
};
const JAUREGUI: LocalityRef = {
  slug: "jauregui",
  name: "Jáuregui",
  center: { lat: -34.6001591, lng: -59.1741206 },
};
const OPEN_DOOR: LocalityRef = {
  slug: "open-door",
  name: "Open Door",
  center: { lat: -34.4910826, lng: -59.0754031 },
};

const response = overpassResponseSchema.parse(
  JSON.parse(readFileSync("tests/fixtures/osm/overpass-lujan.json", "utf8")),
);

function propose(queried: LocalityRef[]) {
  return proposeNeighborhoods(
    queried.map((locality) => ({ locality, response })),
    [LUJAN, JAUREGUI, OPEN_DOOR],
  );
}

describe("consulta de Overpass", () => {
  it("busca por radio alrededor del centro y pide el punto de cada elemento", () => {
    expect(buildOverpassQuery(LUJAN.center, 7000)).toBe(
      '[out:json][timeout:60];nwr(around:7000,-34.5661734,-59.1152598)[place~"^(neighbourhood|suburb|quarter)$"];out center tags;',
    );
  });
});

describe("proposeNeighborhoods", () => {
  const result = propose([LUJAN, JAUREGUI]);
  const lujan = result.get("lujan") ?? [];
  const jauregui = result.get("jauregui") ?? [];
  const find = (list: typeof lujan, osmId: string) => list.find((item) => item.osmId === osmId);

  it("ignora lo que no tiene nombre o no es barrio, y no repite un elemento entre localidades", () => {
    const ids = [...lujan, ...jauregui].map((item) => item.osmId);
    expect(ids).not.toContain("node/1009");
    expect(ids).not.toContain("node/1010");
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toHaveLength(8);
  });

  it("asigna cada barrio a la localidad más cercana, con el punto de nodos y de áreas", () => {
    expect(find(lujan, "node/1001")).toMatchObject({
      name: "Barrio Los Ceibos",
      slug: "barrio-los-ceibos",
      osmPlace: "neighbourhood",
    });
    expect(find(lujan, "way/2002")?.center).toEqual({ lat: -34.5655, lng: -59.1203 });
    expect(find(jauregui, "node/1007")?.name).toBe("Villa Flandria");
    expect(find(lujan, "node/1007")).toBeUndefined();
  });

  it("deja bien a los que no tienen nada raro", () => {
    for (const item of [
      find(lujan, "node/1001"),
      find(lujan, "way/2002"),
      find(jauregui, "node/1007"),
    ]) {
      expect(item).toMatchObject({ suspicious: false, reasons: [] });
    }
  });

  it("marca un cuartel como sospechoso", () => {
    expect(find(lujan, "relation/3003")).toMatchObject({ suspicious: true });
    expect(find(lujan, "relation/3003")?.reasons.join(" ")).toMatch(/cuartel/i);
  });

  it("marca los nombres repetidos en la localidad (el primero queda)", () => {
    const ceibos = lujan.filter((item) => item.slug === "barrio-los-ceibos");
    expect(ceibos).toHaveLength(2);
    expect(ceibos.filter((item) => item.suspicious)).toHaveLength(1);
    expect(ceibos.find((item) => item.suspicious)?.reasons.join(" ")).toMatch(/repetido/);
  });

  it("marca el que se llama como otra localidad", () => {
    const item = find(jauregui, "node/1005");
    expect(item?.suspicious).toBe(true);
    expect(item?.reasons.join(" ")).toMatch(/Jáuregui/);
  });

  it("marca el que cae en un slug reservado (tipo de propiedad)", () => {
    const item = find(lujan, "node/1006");
    expect(item?.suspicious).toBe(true);
    expect(item?.reasons.join(" ")).toMatch(/tipo de propiedad/);
  });

  it("si la localidad más cercana no se consultó, queda en la consultada y sospechoso", () => {
    const item = find(lujan, "node/1008");
    expect(item?.suspicious).toBe(true);
    expect(item?.reasons.join(" ")).toMatch(/más cerca de Open Door/);
  });

  it("con todas las localidades consultadas, ese barrio va a la más cercana sin sospecha", () => {
    const all = propose([LUJAN, JAUREGUI, OPEN_DOOR]);
    const item = all.get("open-door")?.find((entry) => entry.osmId === "node/1008");
    expect(item).toMatchObject({ suspicious: false, reasons: [] });
    expect(all.get("lujan")?.find((entry) => entry.osmId === "node/1008")).toBeUndefined();
  });
});

describe("archivo para revisar", () => {
  it("cumple su esquema, lleva la atribución y se escribe también en texto", () => {
    const proposals = propose([LUJAN, JAUREGUI]);
    const file = buildNeighborhoodsFile([LUJAN, JAUREGUI], proposals, {
      radiusM: 7000,
      generatedAt: new Date("2026-12-08T12:00:00Z"),
    });
    expect(neighborhoodsFileSchema.safeParse(file).success).toBe(true);
    expect(file.attribution).toBe(OSM_ATTRIBUTION);
    const markdown = renderNeighborhoodsMarkdown(file);
    expect(markdown).toContain(OSM_ATTRIBUTION);
    expect(markdown).toContain("Parque Ameghino");
    expect(markdown).toContain("Sospechosos");
  });
});

describe("distanceM", () => {
  it("da una distancia razonable entre Luján y Jáuregui", () => {
    const d = distanceM(LUJAN.center, JAUREGUI.center);
    expect(d).toBeGreaterThan(5500);
    expect(d).toBeLessThan(7500);
  });
});
