import { describe, expect, it } from "vitest";
import { seedLocalities } from "@/db/seed-data";
import {
  findNearestLocality,
  MAX_LOCALITY_MATCH_METERS,
  type GeoLocality,
} from "@/modules/geo/nearest-locality";

const ACTIVE_LOCALITIES: readonly GeoLocality[] = seedLocalities.map((locality) => ({
  provinceSlug: "buenos-aires",
  slug: locality.slug,
  name: locality.name,
  center: locality.center,
}));

describe("findNearestLocality", () => {
  it("asigna Pilar cuando la persona está en Pilar centro o en barrios cercanos", () => {
    const pilarCenter = { lat: -34.4586, lng: -58.9142 };
    const pilarKm50 = { lat: -34.4488, lng: -58.8725 };
    const laLonja = { lat: -34.4622, lng: -58.8473 };

    expect(findNearestLocality(pilarCenter, ACTIVE_LOCALITIES)?.slug).toBe("pilar");
    expect(findNearestLocality(pilarKm50, ACTIVE_LOCALITIES)?.slug).toBe("pilar");
    expect(findNearestLocality(laLonja, ACTIVE_LOCALITIES)?.slug).toBe("pilar");
  });

  it("distingue localidades vecinas eligiendo la más cercana", () => {
    // Luján centro vs Jáuregui vs Moreno vs Merlo
    expect(findNearestLocality({ lat: -34.566, lng: -59.115 }, ACTIVE_LOCALITIES)?.slug).toBe(
      "lujan",
    );
    expect(findNearestLocality({ lat: -34.601, lng: -59.175 }, ACTIVE_LOCALITIES)?.slug).toBe(
      "jauregui",
    );
    expect(findNearestLocality({ lat: -34.64, lng: -58.79 }, ACTIVE_LOCALITIES)?.slug).toBe(
      "moreno",
    );
    expect(findNearestLocality({ lat: -34.661, lng: -58.733 }, ACTIVE_LOCALITIES)?.slug).toBe(
      "merlo",
    );
  });

  it("devuelve null cuando la persona está fuera de las localidades cubiertas", () => {
    const cabaObelisco = { lat: -34.6037, lng: -58.3816 };
    const escobar = { lat: -34.3484, lng: -58.7927 };
    const sanMiguel = { lat: -34.5423, lng: -58.7119 };
    const cordoba = { lat: -31.4201, lng: -64.1888 };

    expect(findNearestLocality(cabaObelisco, ACTIVE_LOCALITIES)).toBeNull();
    expect(findNearestLocality(escobar, ACTIVE_LOCALITIES)).toBeNull();
    expect(findNearestLocality(sanMiguel, ACTIVE_LOCALITIES)).toBeNull();
    expect(findNearestLocality(cordoba, ACTIVE_LOCALITIES)).toBeNull();
  });

  it("ignora localidades sin coordenadas y valida puntos inválidos", () => {
    const localities: GeoLocality[] = [
      { provinceSlug: "buenos-aires", slug: "sin-centro", name: "Sin centro", center: null },
      {
        provinceSlug: "buenos-aires",
        slug: "pilar",
        name: "Pilar",
        center: { lat: -34.4570918, lng: -58.9141609 },
      },
    ];

    expect(findNearestLocality({ lat: -34.457, lng: -58.914 }, localities)?.slug).toBe("pilar");
    expect(findNearestLocality({ lat: Number.NaN, lng: -58.914 }, localities)).toBeNull();
    expect(findNearestLocality({ lat: 95, lng: -58.914 }, localities)).toBeNull();
    expect(
      findNearestLocality({ lat: -34.457, lng: -58.914 }, [], MAX_LOCALITY_MATCH_METERS),
    ).toBeNull();
  });

  it("respeta el radio máximo configurado", () => {
    // Open Door está a ~9 km de Luján; con radio de 5 km desde Luján no entra Open Door.
    const onlyOpenDoor = ACTIVE_LOCALITIES.filter((l) => l.slug === "open-door");
    expect(findNearestLocality({ lat: -34.566, lng: -59.115 }, onlyOpenDoor, 5_000)).toBeNull();
    expect(findNearestLocality({ lat: -34.566, lng: -59.115 }, onlyOpenDoor, 12_000)?.slug).toBe(
      "open-door",
    );
  });
});
