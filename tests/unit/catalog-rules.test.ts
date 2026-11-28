import { describe, expect, it } from "vitest";
import { seededRandom } from "@/db/seed-demo-data";
import {
  adjustmentIndex,
  currency,
  guarantee,
  listingStatus,
  propertyType,
} from "@/db/schema/enums";
import { assertDemoSeedAllowed, DemoSeedNotAllowedError } from "@/db/seed-demo";
import { circlePolygon } from "@/modules/geo/circle";
import {
  computePublicPoint,
  distanceMeters,
  PUBLIC_POINT_MAX_OFFSET_M,
  PUBLIC_POINT_MIN_OFFSET_M,
  shouldRecomputePublicPoint,
  ZONE_CIRCLE_RADIUS_M,
} from "@/modules/geo/public-point";
import {
  assertNeighborhoodSlug,
  parseZoneSegment,
  ReservedNeighborhoodSlugError,
} from "@/modules/geo/zones";
import {
  ADJUSTMENT_INDEXES,
  CURRENCIES,
  GUARANTEES,
  PROPERTY_TYPES,
} from "@/modules/listings/labels";
import { buildListingPath } from "@/modules/listings/paths";
import { isAutomatedClient } from "@/modules/listings/stats";
import { listingPageState, RENTED_PAGE_DAYS } from "@/modules/listings/visibility";
import {
  imageSrcSet,
  imageUrl,
  isAllowedWidth,
  IMAGE_WIDTHS,
  isValidStorageKey,
  pickWidth,
} from "@/modules/media/images";
import { PROPERTY_TYPE_SLUGS } from "@/lib/slugs";

const lujan = { lat: -34.5661734, lng: -59.1152598 };

describe("valores de los avisos", () => {
  it("coinciden con los enums de la base", () => {
    expect([...PROPERTY_TYPES]).toEqual(propertyType.enumValues);
    expect([...GUARANTEES]).toEqual(guarantee.enumValues);
    expect([...ADJUSTMENT_INDEXES]).toEqual(adjustmentIndex.enumValues);
    expect([...CURRENCIES]).toEqual(currency.enumValues);
    expect(Object.keys(PROPERTY_TYPE_SLUGS)).toEqual(propertyType.enumValues);
    expect(listingStatus.enumValues).toContain("active");
  });
});

describe("punto público", () => {
  it("queda entre 80 y 250 metros del real, siempre dentro del círculo y nunca en el centro", () => {
    const random = seededRandom(7);
    for (let i = 0; i < 500; i++) {
      const publicPoint = computePublicPoint(lujan, random);
      const distance = distanceMeters(lujan, publicPoint);
      expect(distance).toBeGreaterThanOrEqual(PUBLIC_POINT_MIN_OFFSET_M - 0.5);
      expect(distance).toBeLessThanOrEqual(PUBLIC_POINT_MAX_OFFSET_M + 0.5);
      expect(distance).toBeLessThan(ZONE_CIRCLE_RADIUS_M);
    }
  });

  it("se recalcula solo si el pin se mueve más de 100 metros", () => {
    const near = { lat: lujan.lat + 0.0005, lng: lujan.lng }; // ~55 m
    const far = { lat: lujan.lat + 0.002, lng: lujan.lng }; // ~220 m
    expect(shouldRecomputePublicPoint(lujan, near)).toBe(false);
    expect(shouldRecomputePublicPoint(lujan, far)).toBe(true);
  });

  it("el círculo del mapa es un anillo cerrado a 400 metros", () => {
    const ring = circlePolygon(lujan, ZONE_CIRCLE_RADIUS_M, 32);
    expect(ring).toHaveLength(33);
    expect(ring[0]).toEqual(ring.at(-1));
    for (const [lng, lat] of ring) {
      expect(distanceMeters(lujan, { lat, lng })).toBeCloseTo(ZONE_CIRCLE_RADIUS_M, 0);
    }
  });
});

describe("zonas en la dirección", () => {
  it("el tercer tramo es primero tipo y después barrio", () => {
    expect(parseZoneSegment("departamentos")).toEqual({ kind: "type", propertyType: "apartment" });
    expect(parseZoneSegment("centro")).toEqual({ kind: "neighborhood", slug: "centro" });
  });

  it("un barrio no puede llamarse como un tipo", () => {
    for (const slug of Object.values(PROPERTY_TYPE_SLUGS)) {
      expect(() => assertNeighborhoodSlug(slug)).toThrow(ReservedNeighborhoodSlugError);
    }
    expect(assertNeighborhoodSlug("centro")).toBe("centro");
    expect(() => assertNeighborhoodSlug("Centro")).toThrow();
  });
});

describe("dirección de la ficha", () => {
  it("usa tipo, ambientes, localidad y barrio; nunca el título ni la calle", () => {
    expect(
      buildListingPath({
        code: 1042,
        propertyType: "apartment",
        rooms: 2,
        localityName: "Luján",
        neighborhoodName: "Centro",
      }),
    ).toBe("/propiedad/departamento-2-ambientes-lujan-centro-1042");
    expect(
      buildListingPath({
        code: 7,
        propertyType: "shop",
        rooms: null,
        localityName: "General Rodríguez",
        neighborhoodName: null,
      }),
    ).toBe("/propiedad/local-general-rodriguez-7");
  });
});

describe("estado de la ficha", () => {
  const now = new Date("2026-11-28T15:00:00Z");
  const base = { expiresAt: null, rentedAt: null, deletedAt: null };
  it("activo con vigencia futura se ve; vencido no, aunque siga `active`", () => {
    expect(
      listingPageState(
        { ...base, status: "active", expiresAt: new Date(now.getTime() + 1000) },
        now,
      ),
    ).toBe("visible");
    expect(
      listingPageState(
        { ...base, status: "active", expiresAt: new Date(now.getTime() - 1000) },
        now,
      ),
    ).toBe("gone");
  });
  it("alquilado se ve con cartel durante 30 días", () => {
    const day = 24 * 60 * 60 * 1000;
    expect(
      listingPageState(
        { ...base, status: "rented", rentedAt: new Date(now.getTime() - 5 * day) },
        now,
      ),
    ).toBe("rented");
    expect(
      listingPageState(
        {
          ...base,
          status: "rented",
          rentedAt: new Date(now.getTime() - (RENTED_PAGE_DAYS + 1) * day),
        },
        now,
      ),
    ).toBe("gone");
  });
  it("eliminado, pausado, rechazado o borrador no se ven", () => {
    const future = new Date(now.getTime() + 1000);
    expect(
      listingPageState({ ...base, status: "active", expiresAt: future, deletedAt: now }, now),
    ).toBe("gone");
    for (const status of ["paused", "rejected", "draft", "expired", "pending_review"]) {
      expect(listingPageState({ ...base, status, expiresAt: future }, now)).toBe("gone");
    }
  });
});

describe("servicio de imágenes", () => {
  it("solo usa la lista fija de anchos", () => {
    expect(isAllowedWidth(640)).toBe(true);
    expect(isAllowedWidth(641)).toBe(false);
    expect(pickWidth(500)).toBe(640);
    expect(pickWidth(5000)).toBe(1600);
    const set = imageSrcSet("demo/1001-1", 1600, "https://img.example.test");
    const widths = set.split(", ").map((entry) => Number(entry.split(" ")[1]!.replace("w", "")));
    expect(widths).toEqual([...IMAGE_WIDTHS]);
  });

  it("arma el contrato `<base>/<ancho>/<clave>` y cae en la ruta local sin base", () => {
    expect(imageUrl("listings/a b.jpg", 480, "https://img.example.test")).toBe(
      "https://img.example.test/480/listings/a%20b.jpg",
    );
    expect(imageUrl("demo/1001-1", 320, "")).toBe("/api/imagenes/320/demo/1001-1");
  });

  it("rechaza claves raras", () => {
    expect(isValidStorageKey("demo/1001-1")).toBe(true);
    expect(isValidStorageKey("../secreto")).toBe(false);
    expect(isValidStorageKey("/etc/passwd")).toBe(false);
  });
});

describe("visitas", () => {
  it("no cuenta programas automáticos ni precargas", () => {
    const chrome =
      "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
    expect(isAutomatedClient({ userAgent: chrome })).toBe(false);
    expect(isAutomatedClient({ userAgent: chrome, purpose: "prefetch" })).toBe(true);
    expect(isAutomatedClient({ userAgent: null })).toBe(true);
    for (const bot of [
      "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
      "WhatsApp/2.23.20.0",
      "curl/8.5.0",
    ]) {
      expect(isAutomatedClient({ userAgent: bot }), bot).toBe(true);
    }
  });
});

describe("cargador de avisos de prueba", () => {
  it("nunca corre en producción", () => {
    expect(() =>
      assertDemoSeedAllowed({
        VERCEL_ENV: "production",
        DATABASE_URL: "postgres://x@localhost/db",
      }),
    ).toThrow(DemoSeedNotAllowedError);
  });
  it("corre en vistas previas y contra una base local", () => {
    expect(() =>
      assertDemoSeedAllowed({
        VERCEL_ENV: "preview",
        DATABASE_URL: "postgres://x@db.remoto.com/db",
      }),
    ).not.toThrow();
    expect(() =>
      assertDemoSeedAllowed({ DATABASE_URL: "postgres://x@localhost:54329/db" }),
    ).not.toThrow();
  });
  it("no corre contra una base remota sin marcar la vista previa", () => {
    expect(() =>
      assertDemoSeedAllowed({ DATABASE_URL: "postgres://x@aws-0.supabase.com/db" }),
    ).toThrow(DemoSeedNotAllowedError);
  });
});
