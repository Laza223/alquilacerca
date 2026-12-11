import { describe, expect, it } from "vitest";
import {
  canOpenStep,
  commercialFeaturesSchema,
  conditionsStepSchema,
  draftProgress,
  featuresSchemaFor,
  fieldErrorsFrom,
  housingFeaturesSchema,
  locationStepSchema,
  normalizeDni,
  ownerStepSchema,
  roomFeaturesSchema,
  titleStepSchema,
  type DraftData,
} from "@/modules/listings/validation";

const emptyDraft: DraftData = {
  propertyType: "apartment",
  localityId: null,
  neighborhoodId: null,
  exactPoint: null,
  streetText: null,
  showExactAddress: false,
  rooms: null,
  bedrooms: null,
  bathrooms: null,
  areaM2: null,
  hasGarage: false,
  hasOutdoor: false,
  petsAllowed: null,
  furnished: null,
  attributes: null,
  priceAmount: null,
  priceCurrency: "ARS",
  expensesAmount: null,
  noExpenses: false,
  guarantees: [],
  availableFrom: null,
  adjustmentMonths: null,
  adjustmentIndex: null,
  contractMonths: null,
  depositMonths: null,
  advanceMonths: null,
  title: null,
  description: null,
};

const fullDraft: DraftData = {
  ...emptyDraft,
  localityId: "00000000-0000-4000-8000-000000000001",
  exactPoint: { lat: -34.57, lng: -59.1 },
  rooms: 2,
  bedrooms: 1,
  bathrooms: 1,
  hasGarage: true,
  petsAllowed: true,
  furnished: false,
  priceAmount: 450000,
  guarantees: ["payslip"],
  title: "Depto 2 ambientes en Centro",
};

const conditions = {
  priceAmount: 450000,
  priceCurrency: "ARS",
  expensesAmount: null,
  noExpenses: true,
  guarantees: ["payslip", "payslip", "negotiable"],
  availableFrom: null,
  adjustmentMonths: 4,
  adjustmentIndex: "ipc",
  contractMonths: 24,
  depositMonths: 1.5,
  advanceMonths: 1,
};

describe("esquemas de cada paso", () => {
  it("ubicación: localidad, pin dentro del país y calle opcional", () => {
    const ok = locationStepSchema.parse({
      localityId: "00000000-0000-4000-8000-000000000001",
      neighborhoodId: null,
      point: { lat: -34.57, lng: -59.1 },
      streetText: "   ",
      showExactAddress: false,
    });
    expect(ok.streetText).toBeNull();
    expect(locationStepSchema.safeParse({ ...ok, point: { lat: 40.4, lng: -3.7 } }).success).toBe(
      false,
    );
  });

  it("vivienda pide ambientes, dormitorios, baños y los cuatro Sí o No", () => {
    const value = {
      rooms: 2,
      bedrooms: 1,
      bathrooms: 1,
      areaM2: null,
      hasGarage: false,
      hasOutdoor: true,
      petsAllowed: true,
      furnished: false,
    };
    expect(housingFeaturesSchema.safeParse(value).success).toBe(true);
    expect(housingFeaturesSchema.safeParse({ ...value, petsAllowed: null }).success).toBe(false);
    expect(housingFeaturesSchema.safeParse({ ...value, bedrooms: 3 }).success).toBe(false);
  });

  it("habitación no pide ambientes ni dormitorios", () => {
    expect(featuresSchemaFor("room")).toBe(roomFeaturesSchema);
    expect(
      roomFeaturesSchema.safeParse({
        bathrooms: 1,
        areaM2: 12,
        hasGarage: false,
        hasOutdoor: false,
        petsAllowed: false,
        furnished: true,
      }).success,
    ).toBe(true);
  });

  it("local y oficina piden superficie y no mascotas", () => {
    expect(featuresSchemaFor("shop")).toBe(commercialFeaturesSchema);
    expect(featuresSchemaFor("office")).toBe(commercialFeaturesSchema);
    const value = {
      areaM2: 60,
      bathrooms: 1,
      hasStorefront: true,
      hasStorage: false,
      allowedUse: " Gastronomía ",
    };
    expect(commercialFeaturesSchema.parse(value).allowedUse).toBe("Gastronomía");
    expect(commercialFeaturesSchema.safeParse({ ...value, areaM2: null }).success).toBe(false);
  });

  it("condiciones: precio entero, garantías sin repetir y expensas o sin expensas", () => {
    const parsed = conditionsStepSchema.parse(conditions);
    expect(parsed.guarantees).toEqual(["payslip", "negotiable"]);
    expect(conditionsStepSchema.safeParse({ ...conditions, priceAmount: 450000.5 }).success).toBe(
      false,
    );
    expect(conditionsStepSchema.safeParse({ ...conditions, priceAmount: 0 }).success).toBe(false);
    expect(conditionsStepSchema.safeParse({ ...conditions, guarantees: [] }).success).toBe(false);
    expect(conditionsStepSchema.safeParse({ ...conditions, expensesAmount: 80000 }).success).toBe(
      false,
    );
    expect(conditionsStepSchema.safeParse({ ...conditions, depositMonths: 1.3 }).success).toBe(
      false,
    );
  });

  it("condiciones: los meses de depósito, adelanto, contrato y ajuste admiten valores fuera de los botones", () => {
    const parse = (changes: Record<string, number | null>) =>
      conditionsStepSchema.safeParse({ ...conditions, ...changes });
    expect(parse({ depositMonths: 4.5, advanceMonths: 3, contractMonths: 60 }).success).toBe(true);
    expect(parse({ adjustmentMonths: 5 }).success).toBe(true);
    expect(parse({ depositMonths: 12, advanceMonths: 12 }).success).toBe(true);

    const tooMuch = parse({ depositMonths: 13, advanceMonths: 13 });
    expect(tooMuch.success).toBe(false);
    if (!tooMuch.success) {
      expect(fieldErrorsFrom(tooMuch.error)).toMatchObject({
        depositMonths: "Hasta 12 meses",
        advanceMonths: "Hasta 12 meses",
      });
    }
    const wrongStep = parse({ depositMonths: 1.3, advanceMonths: 1.5 });
    expect(wrongStep.success).toBe(false);
    if (!wrongStep.success) {
      expect(fieldErrorsFrom(wrongStep.error)).toMatchObject({
        depositMonths: "Escribí meses enteros o medios meses (1, 1,5, 2…)",
        advanceMonths: "Escribí meses enteros",
      });
    }
    expect(parse({ advanceMonths: -1 }).success).toBe(false);
    expect(parse({ contractMonths: 121 }).success).toBe(false);
    expect(parse({ adjustmentMonths: 25 }).success).toBe(false);
  });

  it("condiciones: la disponibilidad no puede ser una fecha pasada", () => {
    const result = conditionsStepSchema.safeParse({ ...conditions, availableFrom: "2020-01-01" });
    expect(result.success).toBe(false);
    if (!result.success) expect(fieldErrorsFrom(result.error)).toHaveProperty("availableFrom");
    expect(
      conditionsStepSchema.safeParse({ ...conditions, availableFrom: "2099-03-01" }).success,
    ).toBe(true);
  });

  it("título entre 10 y 80 caracteres; descripción opcional", () => {
    expect(titleStepSchema.parse({ title: "  Depto   lindo en Centro ", description: "" })).toEqual(
      { title: "Depto lindo en Centro", description: null },
    );
    expect(titleStepSchema.safeParse({ title: "Corto", description: null }).success).toBe(false);
    expect(titleStepSchema.safeParse({ title: "x".repeat(81), description: null }).success).toBe(
      false,
    );
  });

  it("tus datos: DNI sin puntos y WhatsApp normalizado", () => {
    const parsed = ownerStepSchema.parse({
      firstName: " Ana ",
      lastName: "Pérez",
      dni: "30.123.456",
      whatsapp: "02323 15 123456",
      hideName: false,
    });
    expect(parsed).toMatchObject({ firstName: "Ana", dni: "30123456", whatsapp: "+5492323123456" });
    const wrong = ownerStepSchema.safeParse({
      firstName: "Ana",
      lastName: "Pérez",
      dni: "123",
      whatsapp: "123",
      hideName: false,
    });
    expect(wrong.success).toBe(false);
    if (!wrong.success) {
      const errors = fieldErrorsFrom(wrong.error);
      expect(errors.dni).toMatch(/DNI/);
      expect(errors.whatsapp).toMatch(/2323 123456/);
    }
  });

  it("DNI vacío significa que no cambia", () => {
    expect(
      ownerStepSchema.parse({
        firstName: "Ana",
        lastName: "Pérez",
        dni: "",
        whatsapp: "11 2345 6789",
        hideName: true,
      }).dni,
    ).toBeNull();
    expect(normalizeDni("1.234.567")).toBe("1234567");
    expect(normalizeDni("123456789")).toBeNull();
  });
});

describe("progreso del borrador", () => {
  const nothing = { readyPhotos: 0, pendingPhotos: 0, ownerComplete: false };

  it("un borrador recién creado sigue en ubicación", () => {
    const progress = draftProgress(emptyDraft, nothing);
    expect(progress.firstIncomplete).toBe("location");
    expect(canOpenStep("type", progress)).toBe(true);
    expect(canOpenStep("location", progress)).toBe(true);
    expect(canOpenStep("features", progress)).toBe(false);
  });

  it("las fotos que se están subiendo dejan avanzar, pero para confirmar hace falta una lista", () => {
    const uploading = draftProgress(fullDraft, {
      readyPhotos: 0,
      pendingPhotos: 2,
      ownerComplete: true,
    });
    expect(uploading.firstIncomplete).toBe("preview");
    expect(uploading.readyToSubmit).toBe(false);
    const ready = draftProgress(fullDraft, {
      readyPhotos: 1,
      pendingPhotos: 0,
      ownerComplete: true,
    });
    expect(ready.readyToSubmit).toBe(true);
  });

  it("sin datos del dueño se queda en ese paso", () => {
    expect(draftProgress(fullDraft, { ...nothing, readyPhotos: 3 }).firstIncomplete).toBe("owner");
  });

  it("al cambiar a Local las características de vivienda dejan de alcanzar", () => {
    const progress = draftProgress(
      { ...fullDraft, propertyType: "shop" },
      { readyPhotos: 1, pendingPhotos: 0, ownerComplete: true },
    );
    expect(progress.firstIncomplete).toBe("features");
  });
});
