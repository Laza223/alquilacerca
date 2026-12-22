import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  type ListingSocialContent,
  listingShareImagePath,
  listingShareText,
  listingSocialCaption,
  listingSocialImagePath,
  shareImageVersion,
  siteHost,
  socialImageFileName,
  socialImageFormatFromSlug,
  zoneShareImagePath,
} from "@/lib/seo";
import type { PublicListingDetail } from "@/modules/listings/public";
import {
  MAX_SHARE_IMAGE_BYTES,
  renderListingShareImage,
  renderZoneShareImage,
} from "@/modules/media/og-image";
import {
  factsThatFit,
  priceFontSize,
  renderListingSocialImage,
  socialPhotoSizes,
} from "@/modules/media/social-image";

type VersionInput = Parameters<typeof shareImageVersion>[0];

const listing: VersionInput & Pick<PublicListingDetail, "code" | "expensesAmount" | "noExpenses"> =
  {
    code: 1042,
    expensesAmount: null,
    noExpenses: false,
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
    expect(listingSocialImagePath(1042, "post", base)).toBe(`/og/propiedad/1042/posteo?v=${base}`);
    expect(listingSocialImagePath(1042, "story", base)).toBe(
      `/og/propiedad/1042/historia?v=${base}`,
    );
  });
});

describe("imagen para Instagram: direcciones y texto", () => {
  it("lee el formato de la dirección y nombra el archivo", () => {
    expect(socialImageFormatFromSlug("posteo")).toBe("post");
    expect(socialImageFormatFromSlug("historia")).toBe("story");
    expect(socialImageFormatFromSlug("post")).toBeNull();
    expect(socialImageFormatFromSlug("")).toBeNull();
    expect(socialImageFileName(1042, "story")).toBe("alquilacerca-1042-historia.jpg");
  });

  it("muestra el dominio sin www ni protocolo", () => {
    expect(siteHost("https://www.alquilacerca.com")).toBe("alquilacerca.com");
    expect(siteHost("https://alquilacerca.com/")).toBe("alquilacerca.com");
    expect(siteHost("http://localhost:3000")).toBe("localhost:3000");
  });

  it("el texto sugerido lleva tipo, zona, precio y código", () => {
    expect(listingSocialCaption(listing, "alquilacerca.com")).toBe(
      "Alquilo departamento de 2 ambientes en Centro, Luján, a $450.000 por mes. " +
        "Trato directo con el dueño. " +
        "Mirá las fotos en alquilacerca.com (código 1042) y escribime por WhatsApp desde ahí.",
    );
    expect(listingSocialCaption({ ...listing, rooms: 1 }, "x.com")).toMatch(
      /^Alquilo departamento monoambiente en/,
    );
    expect(listingSocialCaption({ ...listing, propertyType: "ph" }, "x.com")).toMatch(
      /^Alquilo PH de 2 ambientes en/,
    );
    expect(listingSocialCaption({ ...listing, propertyType: "shop" }, "x.com")).toMatch(
      /^Alquilo local en Centro, Luján,/,
    );
  });

  it("el texto sugerido avisa las expensas, para no mostrar un precio a medias", () => {
    expect(listingSocialCaption({ ...listing, expensesAmount: 50000 }, "x.com")).toContain(
      "a $450.000 por mes más $50.000 de expensas.",
    );
    expect(listingSocialCaption({ ...listing, noExpenses: true }, "x.com")).toContain(
      "a $450.000 por mes, sin expensas.",
    );
  });

  it("el texto sugerido no tiene de dónde sacar calle, teléfono ni dueño", () => {
    // Recibe solo campos de la lectura pública: con datos privados de más, no los usa.
    const withPrivate = { ...listing, street: "Av. Siempreviva 742", phone: "1122334455" };
    const caption = listingSocialCaption(withPrivate, "alquilacerca.com");
    expect(caption).not.toMatch(/Siempreviva|1122334455/);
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

  const content: ListingSocialContent = {
    code: 1042,
    price: "$450.000",
    expenses: "+ $65.000 de expensas",
    headline: "Departamento de 2 ambientes en Centro, Luján",
    facts: [
      { icon: "bedroom", label: "1 dormitorio" },
      { icon: "area", label: "45 m²" },
      { icon: "pets", label: "Acepta mascotas" },
      { icon: "garage", label: "Cochera" },
    ],
    photos: [],
  };

  it("el posteo y la historia salen en JPG y en su tamaño, con tres fotos, una o ninguna", async () => {
    for (const format of ["post", "story"] as const) {
      for (const count of [3, 1, 0]) {
        const photos = await Promise.all(
          socialPhotoSizes(format, count).map(async (size) => {
            const photo = await sharp({ create: { ...size, channels: 3, background: "#808080" } })
              .jpeg()
              .toBuffer();
            return `data:image/jpeg;base64,${photo.toString("base64")}`;
          }),
        );
        const image = await renderListingSocialImage({
          format,
          content,
          photos,
          host: "alquilacerca.com",
        });
        const meta = await sharp(image).metadata();
        expect(meta.format).toBe("jpeg");
        expect([meta.width, meta.height]).toEqual(format === "post" ? [1080, 1350] : [1080, 1920]);
        expect(image.length).toBeLessThan(1024 * 1024);
      }
    }
  }, 60000);

  it("con menos de tres fotos usa solo la portada", () => {
    expect(socialPhotoSizes("post", 0)).toHaveLength(0);
    expect(socialPhotoSizes("post", 2)).toHaveLength(1);
    expect(socialPhotoSizes("story", 3)).toHaveLength(3);
  });

  it("saltea los datos que no entran en el renglón y achica un precio largo", () => {
    const shown = factsThatFit(content.facts);
    expect(shown.length).toBeGreaterThanOrEqual(3);
    expect(factsThatFit(content.facts, 300).map((fact) => fact.icon)).toEqual(["bedroom"]);
    expect(priceFontSize("$450.000", "Sin expensas")).toBe(108);
    expect(priceFontSize("US$ 12.500", "+ $1.250.000 de expensas")).toBeLessThan(100);
  });

  it("la de una localidad también", async () => {
    await check(
      await renderZoneShareImage({ localityName: "Luján", provinceName: "Buenos Aires" }),
    );
  }, 30000);
});
