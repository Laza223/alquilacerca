import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  listingShareImagePath,
  listingShareText,
  shareImageVersion,
  zoneShareImagePath,
} from "@/lib/seo";
import type { PublicListingDetail } from "@/modules/listings/public";
import {
  MAX_SHARE_IMAGE_BYTES,
  renderListingShareImage,
  renderZoneShareImage,
} from "@/modules/media/og-image";

type VersionInput = Parameters<typeof shareImageVersion>[0];

const listing: VersionInput & Pick<PublicListingDetail, "code"> = {
  code: 1042,
  propertyType: "apartment",
  rooms: 2,
  priceAmount: 450000,
  priceCurrency: "ARS",
  status: "active",
  cover: { storageKey: "photos/a/1", width: 1600, height: 1200 },
  zone: {
    provinceSlug: "buenos-aires",
    provinceName: "Buenos Aires",
    localitySlug: "lujan",
    localityName: "Luján",
    neighborhoodSlug: "centro",
    neighborhoodName: "Centro",
  },
};

describe("texto de la imagen para compartir", () => {
  it("lleva precio, tipo con ambientes y barrio con localidad", () => {
    expect(listingShareText(listing)).toEqual({
      price: "$450.000",
      kind: "Departamento · 2 ambientes",
      place: "Centro, Luján",
    });
  });

  it("monoambiente, sin ambientes en locales y oficinas, y en dólares", () => {
    expect(listingShareText({ ...listing, rooms: 1 }).kind).toBe("Departamento · Monoambiente");
    expect(listingShareText({ ...listing, propertyType: "shop" }).kind).toBe("Local");
    expect(listingShareText({ ...listing, priceCurrency: "USD", priceAmount: 1200 }).price).toMatch(
      /US\$\s?1\.200/,
    );
    expect(
      listingShareText({ ...listing, zone: { ...listing.zone, neighborhoodName: null } }).place,
    ).toBe("Luján");
  });
});

describe("versión de la imagen para compartir", () => {
  const base = shareImageVersion(listing);

  it("es estable y cambia con lo que muestra la imagen", () => {
    expect(shareImageVersion({ ...listing })).toBe(base);
    expect(shareImageVersion({ ...listing, priceAmount: 460000 })).not.toBe(base);
    expect(shareImageVersion({ ...listing, rooms: 3 })).not.toBe(base);
    expect(
      shareImageVersion({ ...listing, cover: { storageKey: "photos/a/2", width: 1, height: 1 } }),
    ).not.toBe(base);
    expect(shareImageVersion({ ...listing, status: "rented" })).not.toBe(base);
    expect(
      shareImageVersion({ ...listing, zone: { ...listing.zone, neighborhoodSlug: "otro" } }),
    ).not.toBe(base);
  });

  it("va en la dirección de la imagen", () => {
    expect(listingShareImagePath(1042, base)).toBe(`/og/propiedad/1042?v=${base}`);
    expect(zoneShareImagePath("buenos-aires", "lujan")).toBe("/og/zona/buenos-aires/lujan");
  });
});

describe("imagen generada", () => {
  async function check(image: Buffer) {
    const meta = await sharp(image).metadata();
    expect(meta.format).toBe("jpeg");
    expect([meta.width, meta.height]).toEqual([1200, 630]);
    expect(image.length).toBeLessThan(MAX_SHARE_IMAGE_BYTES);
  }

  it("la de un aviso, con y sin portada, es un JPG de 1200 × 630 y menos de 300 KB", async () => {
    const photo = await sharp({
      create: {
        width: 1600,
        height: 1200,
        channels: 3,
        background: "#808080",
        noise: { type: "gaussian", mean: 128, sigma: 60 },
      },
    })
      .jpeg()
      .toBuffer();
    const cover = `data:image/jpeg;base64,${photo.toString("base64")}`;
    const text = listingShareText(listing);
    await check(await renderListingShareImage({ text, cover, rented: false }));
    await check(await renderListingShareImage({ text, cover: null, rented: true }));
  }, 30000);

  it("la de una localidad también", async () => {
    await check(
      await renderZoneShareImage({ localityName: "Luján", provinceName: "Buenos Aires" }),
    );
  }, 30000);
});
