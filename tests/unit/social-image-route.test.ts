import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  listingSocialContent,
  listingSocialImagePath,
  listingSocialShare,
  socialImageVersion,
} from "@/lib/seo";
import type { PublicListingDetail, PublicListingPage } from "@/modules/listings/public";

const mocks = vi.hoisted(() => ({
  listingPage: vi.fn<(code: number) => Promise<PublicListingPage | null>>(),
  fetchCover: vi.fn(async () => ({ status: "none" as const })),
  render: vi.fn(async () => Buffer.from("jpg")),
}));

vi.mock("@/modules/listings/public", () => ({ catalog: { listingPage: mocks.listingPage } }));
vi.mock("@/modules/media/og-image", () => ({ fetchCover: mocks.fetchCover }));
vi.mock("@/modules/media/social-image", () => ({
  renderListingSocialImage: mocks.render,
  socialPhotoSizes: (_format: string, count: number) =>
    Array.from({ length: count }, () => ({ width: 100, height: 100 })),
}));

const { GET } = await import("@/app/og/propiedad/[code]/[format]/route");
const { getListingSocialShare } = await import("@/modules/listings/social-share");

const listing: PublicListingDetail = {
  code: 1042,
  path: "/propiedad/departamento-2-ambientes-lujan-centro-1042",
  propertyType: "apartment",
  title: "Departamento luminoso",
  priceAmount: 450000,
  priceCurrency: "ARS",
  expensesAmount: 50000,
  noExpenses: false,
  rooms: 2,
  bedrooms: 1,
  bathrooms: 1,
  areaM2: 45,
  petsAllowed: true,
  hasGarage: false,
  guarantees: ["payslip"],
  isFeatured: false,
  publishedAt: "2026-11-20T12:00:00.000Z",
  zone: {
    provinceSlug: "buenos-aires",
    provinceName: "Buenos Aires",
    localitySlug: "lujan",
    localityName: "Luján",
    neighborhoodSlug: "centro",
    neighborhoodName: "Centro",
  },
  cover: null,
  photoCount: 0,
  status: "active",
  description: "Lindo depto.",
  hasOutdoor: false,
  furnished: false,
  availableFrom: null,
  adjustmentMonths: 3,
  adjustmentIndex: "ipc",
  contractMonths: 24,
  depositMonths: 1,
  advanceMonths: 1,
  commercial: null,
  photos: [],
  publicPoint: { lat: -34.5, lng: -59.1 },
  // Solo la ve la ficha si el dueño la activó: la imagen nunca la usa.
  exactLocation: { street: "Av. Siempreviva 742", point: { lat: -34.51, lng: -59.11 } },
  ownerDisplayName: "Marta",
  lastCheckinAt: null,
  rentedAt: null,
  updatedAt: "2026-11-20T12:00:00.000Z",
};

const version = socialImageVersion(listingSocialContent(listing));

function get(path: string, code = "1042", format = "posteo") {
  return GET(new Request(`https://alquilacerca.com${path}`), {
    params: Promise.resolve({ code, format }),
  });
}

beforeEach(() => {
  mocks.listingPage.mockReset();
  mocks.render.mockClear();
});

describe("ruta del posteo y la historia para Instagram", () => {
  it("arma la versión vigente con el código y el dominio, sin datos privados", async () => {
    mocks.listingPage.mockResolvedValue({ state: "visible", listing });
    const response = await get(listingSocialImagePath(1042, "story", version), "1042", "historia");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/jpeg");
    expect(mocks.render).toHaveBeenCalledTimes(1);
    const input = JSON.stringify(mocks.render.mock.calls[0]);
    expect(input).toContain('"format":"story"');
    expect(input).toContain('"code":1042');
    expect(input).not.toMatch(/Siempreviva|Marta/);
  });

  it("una versión vieja redirige a la vigente sin armar nada", async () => {
    mocks.listingPage.mockResolvedValue({ state: "visible", listing });
    const response = await get("/og/propiedad/1042/posteo?v=viejo");
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(
      `https://alquilacerca.com${listingSocialImagePath(1042, "post", version)}`,
    );
    expect(mocks.render).not.toHaveBeenCalled();
  });

  it("un parámetro de más redirige: no se pueden forzar imágenes nuevas", async () => {
    mocks.listingPage.mockResolvedValue({ state: "visible", listing });
    const response = await get(`${listingSocialImagePath(1042, "post", version)}&n=1`);
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(
      `https://alquilacerca.com${listingSocialImagePath(1042, "post", version)}`,
    );
    expect(mocks.render).not.toHaveBeenCalled();
  });

  it("formato o código inventados dan 404 sin leer la base", async () => {
    expect((await get("/og/propiedad/1042/reel", "1042", "reel")).status).toBe(404);
    expect((await get("/og/propiedad/abc/posteo", "abc")).status).toBe(404);
    expect(mocks.listingPage).not.toHaveBeenCalled();
  });

  it("un aviso alquilado o que ya no está da 404", async () => {
    mocks.listingPage.mockResolvedValue({ state: "rented", listing });
    expect((await get(listingSocialImagePath(1042, "post", version))).status).toBe(404);
    mocks.listingPage.mockResolvedValue({
      state: "gone",
      zone: listing.zone,
      propertyType: "apartment",
    });
    expect((await get(listingSocialImagePath(1042, "post", version))).status).toBe(404);
    expect(mocks.render).not.toHaveBeenCalled();
  });
});

describe("fotos que fallan y direcciones raras", () => {
  const photo = (storageKey: string) => ({ storageKey, width: 1, height: 1 });
  const withThree = { ...listing, photos: [photo("a/1"), photo("a/2"), photo("a/3")] };
  const path = () =>
    listingSocialImagePath(1042, "post", socialImageVersion(listingSocialContent(withThree)));

  it("si falla una de las tres, vuelve a recortar una sola al tamaño grande", async () => {
    mocks.listingPage.mockResolvedValue({ state: "visible", listing: withThree });
    mocks.fetchCover.mockClear();
    mocks.fetchCover
      .mockResolvedValueOnce({ status: "none" })
      .mockResolvedValueOnce({ status: "ok", dataUri: "chica" } as never)
      .mockResolvedValueOnce({ status: "none" })
      .mockResolvedValueOnce({ status: "ok", dataUri: "grande" } as never);
    const response = await get(path());
    expect(mocks.fetchCover).toHaveBeenCalledTimes(4);
    expect(mocks.render).toHaveBeenCalledWith(expect.objectContaining({ photos: ["grande"] }));
    expect(response.headers.get("cache-control")).toContain("max-age=300");
  });

  it("variantes de la dirección vigente redirigen sin armar nada", async () => {
    mocks.listingPage.mockResolvedValue({ state: "visible", listing });
    const current = listingSocialImagePath(1042, "post", version);
    for (const variant of [
      `${current}&`,
      current.replace("?", "?&"),
      current.replace("v=", "%76="),
    ]) {
      expect((await get(variant)).status).toBe(308);
    }
    expect((await get(current, "001042")).status).toBe(404);
    expect(mocks.render).not.toHaveBeenCalled();
  });
});

describe("contenido de la imagen", () => {
  const versionOf = (change: Partial<PublicListingDetail>) =>
    socialImageVersion(listingSocialContent({ ...listing, ...change }));

  it("lleva precio, expensas, frase y los datos que ayudan a decidir", () => {
    expect(listingSocialContent(listing)).toEqual({
      code: 1042,
      price: "$450.000",
      expenses: "+ $50.000 de expensas",
      headline: "Departamento de 2 ambientes en Centro, Luján",
      facts: [
        { icon: "bedroom", label: "1 dormitorio" },
        { icon: "area", label: "45 m²" },
        { icon: "pets", label: "Acepta mascotas" },
        { icon: "bathroom", label: "1 baño" },
      ],
      photos: [],
    });
  });

  it("un local no muestra ambientes ni mascotas, y sí vidriera y depósito", () => {
    const shop = listingSocialContent({
      ...listing,
      propertyType: "shop",
      commercial: { hasStorefront: true, hasStorage: true, allowedUse: null },
    });
    expect(shop.headline).toBe("Local en Centro, Luján");
    expect(shop.facts.map((fact) => fact.icon)).toEqual([
      "area",
      "storefront",
      "storage",
      "bathroom",
    ]);
  });

  it("la versión cambia con cualquier cosa que se ve, y no con lo que no se ve", () => {
    expect(versionOf({ priceAmount: 460000 })).not.toBe(version);
    expect(versionOf({ expensesAmount: 60000 })).not.toBe(version);
    expect(versionOf({ petsAllowed: false })).not.toBe(version);
    expect(versionOf({ photos: [{ storageKey: "a/2", width: 1, height: 1 }] })).not.toBe(version);
    expect(versionOf({ ownerDisplayName: "Otra", description: "Otra" })).toBe(version);
  });

  it("si una foto no se pudo bajar, la imagen se guarda poco tiempo", async () => {
    const withPhoto = { ...listing, photos: [{ storageKey: "a/2", width: 1, height: 1 }] };
    mocks.listingPage.mockResolvedValue({ state: "visible", listing: withPhoto });
    const current = socialImageVersion(listingSocialContent(withPhoto));
    const response = await get(listingSocialImagePath(1042, "post", current));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("max-age=300");
  });
});

describe("datos de la hoja", () => {
  it("usa la misma versión que la ruta y solo existe con el aviso visible", async () => {
    mocks.listingPage.mockResolvedValue({ state: "visible", listing });
    expect(await getListingSocialShare(1042)).toEqual(listingSocialShare(listing));
    expect(listingSocialShare(listing).images.story.src).toBe(
      listingSocialImagePath(1042, "story", version),
    );
    mocks.listingPage.mockResolvedValue({ state: "rented", listing });
    expect(await getListingSocialShare(1042)).toBeNull();
    mocks.listingPage.mockResolvedValue(null);
    expect(await getListingSocialShare(1042)).toBeNull();
  });
});
