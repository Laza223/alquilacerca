import { describe, expect, it } from "vitest";
import { proposeTitle, type TitleInput } from "@/modules/listings/title";
import { TITLE_MAX, TITLE_MIN } from "@/modules/listings/validation";

const base: TitleInput = {
  propertyType: "apartment",
  rooms: 2,
  neighborhoodName: "Centro",
  localityName: "Luján",
  noExpenses: false,
  hasGarage: false,
  hasOutdoor: false,
  petsAllowed: false,
  furnished: false,
  hasStorefront: null,
  hasStorage: null,
};

describe("título propuesto", () => {
  it("arma tipo, ambientes y barrio", () => {
    expect(proposeTitle(base)).toBe("Depto 2 ambientes en Centro");
  });

  it("suma la condición más destacada", () => {
    expect(proposeTitle({ ...base, hasGarage: true, petsAllowed: true })).toBe(
      "Depto 2 ambientes en Centro, con cochera",
    );
    expect(proposeTitle({ ...base, noExpenses: true, hasGarage: true })).toBe(
      "Depto 2 ambientes en Centro, sin expensas",
    );
    expect(proposeTitle({ ...base, petsAllowed: true })).toBe(
      "Depto 2 ambientes en Centro, acepta mascotas",
    );
  });

  it("monoambiente y 6 o más", () => {
    expect(proposeTitle({ ...base, rooms: 1 })).toBe("Depto monoambiente en Centro");
    expect(proposeTitle({ ...base, propertyType: "house", rooms: 7 })).toBe(
      "Casa 6 o más ambientes en Centro",
    );
  });

  it("usa la localidad si no hay barrio, y concuerda el género", () => {
    expect(
      proposeTitle({
        ...base,
        propertyType: "room",
        rooms: null,
        neighborhoodName: null,
        furnished: true,
      }),
    ).toBe("Habitación en Luján, amoblada");
  });

  it("locales y oficinas destacan vidriera y depósito", () => {
    expect(proposeTitle({ ...base, propertyType: "shop", rooms: null, hasStorefront: true })).toBe(
      "Local en Centro, con vidriera",
    );
    expect(proposeTitle({ ...base, propertyType: "office", rooms: null, hasStorage: true })).toBe(
      "Oficina en Centro, con depósito",
    );
  });

  it("nunca pasa el largo máximo y cumple el mínimo con una zona", () => {
    const long = proposeTitle({
      ...base,
      neighborhoodName: "Barrio con un nombre larguísimo que no entra en ningún título",
      hasGarage: true,
    });
    expect(long.length).toBeLessThanOrEqual(TITLE_MAX);
    expect(
      proposeTitle({ ...base, propertyType: "ph", rooms: null, neighborhoodName: null }).length,
    ).toBeGreaterThanOrEqual(TITLE_MIN);
  });
});
