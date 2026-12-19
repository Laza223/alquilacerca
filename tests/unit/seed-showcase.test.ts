import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { seedLocalities } from "@/db/seed-data";
import {
  assertShowcaseAllowed,
  DEFAULT_SHOWCASE_PHOTOS_DIR,
  isRemoteDatabase,
  resolveShowcaseStorage,
  ShowcaseConfirmationError,
} from "@/db/seed-showcase";
import {
  buildShowcaseListings,
  buildShowcaseOwners,
  LOCALITY_SHOWCASE_TEMPLATES,
  SHOWCASE_OWNER_PREFIX,
  SHOWCASE_PHOTO_SETS,
  SHOWCASE_PHOTOS_PER_LISTING,
  type ActiveLocalityInput,
} from "@/db/seed-showcase-data";
import { normalizeArPhone } from "@/lib/phone";
import {
  distanceMeters,
  PUBLIC_POINT_MAX_OFFSET_M,
  PUBLIC_POINT_MIN_OFFSET_M,
} from "@/modules/geo/public-point";
import { PROPERTY_TYPES } from "@/modules/listings/labels";
import { findBrokerKeywords, findContactData } from "@/modules/listings/text-checks";
import {
  conditionsStepSchema,
  featuresSchemaFor,
  featureShape,
  titleStepSchema,
} from "@/modules/listings/validation";
import { isCleanPhoto } from "@/modules/media/image-metadata";
import { StorageNotConfiguredError } from "@/modules/media/storage";

const COMMON_BROKER_KEYWORDS = [
  "inmobiliaria",
  "corredor",
  "martillero",
  "honorarios",
  "comision",
  "tasacion",
  "cucicba",
  "cmcpsi",
];

function mockActiveLocalities(): ActiveLocalityInput[] {
  return seedLocalities.map((locality, index) => ({
    id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
    slug: locality.slug,
    name: locality.name,
    center: locality.center,
    neighborhoods: [],
  }));
}

describe("datos de muestra realistas", () => {
  it("cubre todas las localidades iniciales con distribucion organica y fotos sin repetir por zona", () => {
    const localities = mockActiveLocalities();
    const specs = buildShowcaseListings(localities);

    const expectedTotal = seedLocalities.reduce(
      (sum, locality) => sum + (LOCALITY_SHOWCASE_TEMPLATES[locality.slug]?.length ?? 0),
      0,
    );
    expect(specs).toHaveLength(expectedTotal);

    const countsByLocality: number[] = [];
    for (const locality of seedLocalities) {
      const configured = LOCALITY_SHOWCASE_TEMPLATES[locality.slug];
      expect(configured, locality.slug).toBeDefined();
      const inLocality = specs.filter((s) => s.localitySlug === locality.slug);
      expect(inLocality, locality.slug).toHaveLength(configured!.length);
      countsByLocality.push(inLocality.length);

      const photoSets = new Set(inLocality.map((s) => s.photoSet));
      expect(photoSets.size, `fotos repetidas en ${locality.slug}`).toBe(inLocality.length);
    }

    // La distribución es orgánica (variada según tamaño de localidad, no uniforme).
    expect(new Set(countsByLocality).size).toBeGreaterThanOrEqual(4);
    expect(Math.max(...countsByLocality)).toBeLessThanOrEqual(4);
    expect(Math.min(...countsByLocality)).toBe(0);
  });

  it("tambien genera 2 publicaciones validas para una localidad nueva agregada desde admin", () => {
    const extra: ActiveLocalityInput = {
      id: "00000000-0000-4000-8000-000000000099",
      slug: "san-andres-de-giles",
      name: "San Andrés de Giles",
      center: { lat: -34.445, lng: -59.442 },
      neighborhoods: [
        {
          id: "00000000-0000-4000-8000-000000000199",
          slug: "centro",
          name: "Centro",
          center: { lat: -34.4455, lng: -59.4425 },
        },
      ],
    };

    const specs = buildShowcaseListings([extra]);
    expect(specs).toHaveLength(2);
    expect(new Set(specs.map((s) => s.photoSet)).size).toBe(2);
    expect(specs.every((s) => s.neighborhoodId === extra.neighborhoods[0]!.id)).toBe(true);
  });

  it("ignora barrios de prueba (`barrio-prueba-*`) si existen en la base local", () => {
    const withFakeHoods: ActiveLocalityInput = {
      id: "00000000-0000-4000-8000-000000000001",
      slug: "lujan",
      name: "Luján",
      center: { lat: -34.5661734, lng: -59.1152598 },
      neighborhoods: [
        {
          id: "00000000-0000-4000-8000-000000000101",
          slug: "barrio-prueba-norte",
          name: "Barrio Prueba Norte",
          center: { lat: -34.55, lng: -59.11 },
        },
        {
          id: "00000000-0000-4000-8000-000000000102",
          slug: "san-bernardo",
          name: "San Bernardo",
          center: { lat: -34.56, lng: -59.11 },
        },
      ],
    };

    const specs = buildShowcaseListings([withFakeHoods]);
    expect(specs.every((s) => s.neighborhoodId === "00000000-0000-4000-8000-000000000102")).toBe(
      true,
    );
  });

  it("la home (top 8 destacados y top 8 recientes) no repite fotos y cubre los 6 tipos", () => {
    const specs = buildShowcaseListings(mockActiveLocalities());
    const byRecency = [...specs].sort((a, b) => a.publishedHoursAgo - b.publishedHoursAgo);

    const topRecent = byRecency.slice(0, 8);
    expect(new Set(topRecent.map((s) => s.photoSet)).size).toBe(8);
    expect(new Set(topRecent.map((s) => s.propertyType))).toEqual(new Set(PROPERTY_TYPES));

    const topFeatured = byRecency.filter((s) => s.featuredDays !== null).slice(0, 8);
    expect(topFeatured).toHaveLength(8);
    expect(new Set(topFeatured.map((s) => s.photoSet)).size).toBe(8);
    expect(new Set(topFeatured.map((s) => s.localitySlug)).size).toBe(8);
  });

  it("cada publicacion cumple todas las validaciones reales y no filtra contacto ni palabras de inmobiliaria", () => {
    const specs = buildShowcaseListings(mockActiveLocalities());
    const now = new Date();

    for (const spec of specs) {
      const label = `${spec.localitySlug}: ${spec.title}`;

      const shape = featureShape(spec.propertyType);
      const featuresInput =
        shape === "commercial"
          ? {
              areaM2: spec.areaM2,
              bathrooms: spec.bathrooms,
              hasStorefront: spec.commercialAttributes?.has_storefront ?? false,
              hasStorage: spec.commercialAttributes?.has_storage ?? false,
              allowedUse: spec.commercialAttributes?.allowed_use ?? null,
            }
          : shape === "room"
            ? {
                bathrooms: spec.bathrooms,
                areaM2: spec.areaM2,
                hasGarage: spec.hasGarage,
                hasOutdoor: spec.hasOutdoor,
                petsAllowed: spec.petsAllowed,
                furnished: spec.furnished,
              }
            : {
                rooms: spec.rooms,
                bedrooms: spec.bedrooms,
                bathrooms: spec.bathrooms,
                areaM2: spec.areaM2,
                hasGarage: spec.hasGarage,
                hasOutdoor: spec.hasOutdoor,
                petsAllowed: spec.petsAllowed,
                furnished: spec.furnished,
              };
      expect(featuresSchemaFor(spec.propertyType).safeParse(featuresInput).success, label).toBe(
        true,
      );

      const availableFrom = spec.availableFromDays
        ? new Date(now.getTime() + spec.availableFromDays * 86_400_000).toISOString().slice(0, 10)
        : null;
      const conditionsResult = conditionsStepSchema.safeParse({
        priceAmount: spec.priceAmount,
        priceCurrency: spec.priceCurrency,
        expensesAmount: spec.expensesAmount,
        noExpenses: spec.noExpenses,
        guarantees: spec.guarantees,
        availableFrom,
        adjustmentMonths: spec.adjustmentMonths,
        adjustmentIndex: spec.adjustmentIndex,
        contractMonths: spec.contractMonths,
        depositMonths: spec.depositMonths,
        advanceMonths: spec.advanceMonths,
      });
      expect(conditionsResult.success, label).toBe(true);

      const titleResult = titleStepSchema.safeParse({
        title: spec.title,
        description: spec.description,
      });
      expect(titleResult.success, label).toBe(true);

      const fullText = `${spec.title}\n${spec.description}`;
      expect(
        findContactData(fullText, {
          streetText: spec.streetText,
          allowAddress: spec.showExactAddress,
        }),
        `datos de contacto en ${label}`,
      ).toEqual([]);
      expect(
        findBrokerKeywords(fullText, COMMON_BROKER_KEYWORDS),
        `palabras de inmobiliaria en ${label}`,
      ).toEqual([]);

      const offset = distanceMeters(spec.exactPoint, spec.publicPoint);
      expect(offset, label).toBeGreaterThanOrEqual(PUBLIC_POINT_MIN_OFFSET_M - 1);
      expect(offset, label).toBeLessThanOrEqual(PUBLIC_POINT_MAX_OFFSET_M + 1);
    }
  });

  it("los duenos de muestra quedan aislados con prefijo, correo .invalid y telefono valido", () => {
    const owners = buildShowcaseOwners();
    expect(owners.length).toBeGreaterThanOrEqual(10);
    for (const owner of owners) {
      expect(owner.id.startsWith(SHOWCASE_OWNER_PREFIX)).toBe(true);
      expect(owner.email.endsWith(".invalid")).toBe(true);
      expect(normalizeArPhone(owner.whatsappE164).ok).toBe(true);
    }
    expect(owners.some((o) => o.hideName)).toBe(true);
  });
});

describe("seguridad de los scripts de muestra", () => {
  it("bloquea bases remotas o produccion sin confirmacion explicita", () => {
    expect(isRemoteDatabase("postgres://u:p@localhost:54329/db")).toBe(false);
    expect(isRemoteDatabase("postgres://u:p@aws-0-sa-east-1.pooler.supabase.com:6543/db")).toBe(
      true,
    );

    expect(() =>
      assertShowcaseAllowed({
        VERCEL_ENV: "production",
        DATABASE_URL: "postgres://u:p@aws-0-sa-east-1.pooler.supabase.com:6543/db",
      }),
    ).toThrow(ShowcaseConfirmationError);

    expect(() =>
      assertShowcaseAllowed(
        {
          VERCEL_ENV: "production",
          DATABASE_URL: "postgres://u:p@aws-0-sa-east-1.pooler.supabase.com:6543/db",
        },
        { confirmProduction: true },
      ),
    ).not.toThrow();

    expect(() =>
      assertShowcaseAllowed(
        {
          DATABASE_URL: "postgres://u:p@aws-0-sa-east-1.pooler.supabase.com:6543/db",
        },
        { dryRun: true },
      ),
    ).not.toThrow();

    expect(() =>
      assertShowcaseAllowed({ DATABASE_URL: "postgres://u:p@localhost:54329/db" }),
    ).not.toThrow();
  });

  it("exige R2 contra bases remotas y usa almacenamiento local en localhost", () => {
    expect(() =>
      resolveShowcaseStorage({
        DATABASE_URL: "postgres://u:p@aws-0-sa-east-1.pooler.supabase.com:6543/db",
      }),
    ).toThrow(StorageNotConfiguredError);

    const local = resolveShowcaseStorage({
      DATABASE_URL: "postgres://u:p@localhost:54329/db",
    });
    expect(local.kind).toBe("local");

    const r2 = resolveShowcaseStorage({
      DATABASE_URL: "postgres://u:p@aws-0-sa-east-1.pooler.supabase.com:6543/db",
      R2_ACCOUNT_ID: "acc",
      R2_ACCESS_KEY_ID: "key",
      R2_SECRET_ACCESS_KEY: "secret",
      R2_BUCKET: "alquilacerca-photos",
    });
    expect(r2.kind).toBe("r2");
  });
});

describe("banco de fotos de muestra", () => {
  it("tiene las 36 fotos limpias de metadatos para el servicio de imagenes", async () => {
    for (const set of SHOWCASE_PHOTO_SETS) {
      for (let i = 1; i <= SHOWCASE_PHOTOS_PER_LISTING; i++) {
        const file = path.join(DEFAULT_SHOWCASE_PHOTOS_DIR, set, `${i}.jpg`);
        const bytes = await readFile(file);
        expect(bytes.length, `${set}/${i}.jpg`).toBeGreaterThan(10_000);
        expect(isCleanPhoto(bytes), `${set}/${i}.jpg tiene metadatos EXIF/XMP/IPTC/C2PA`).toBe(
          true,
        );
      }
    }
  });
});
