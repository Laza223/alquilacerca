/**
 * Validación de cada paso del quiz de publicación (ver docs/designs/flujos.md, "2. Publicar un aviso",
 * y docs/designs/pantallas.md, P-21 a P-27). El servidor valida todo con estos esquemas, aunque el
 * formulario ya haya validado.
 *
 * Las características cambian según el tipo: vivienda (depto, casa, PH), habitación (sin ambientes
 * ni dormitorios) y comercial (local y oficina: superficie, vidriera, depósito y rubros).
 */
import { z } from "zod";
import type { listings } from "@/db/schema";
import { dayKey } from "@/lib/dates";
import { normalizeArPhone, PHONE_ERROR_MESSAGE } from "@/lib/phone";
import {
  ADJUSTMENT_INDEXES,
  CURRENCIES,
  GUARANTEES,
  isCommercial,
  PROPERTY_TYPES,
  type PropertyType,
} from "./labels";

// --- Pasos ------------------------------------------------------------------------

export const PUBLISH_STEPS = [
  "type",
  "location",
  "features",
  "conditions",
  "photos",
  "title",
  "owner",
  "preview",
] as const;

export type PublishStep = (typeof PUBLISH_STEPS)[number];

/** Dirección de cada paso, en español. */
export const PUBLISH_STEP_PATHS: Record<PublishStep, string> = {
  type: "/publicar/tipo",
  location: "/publicar/ubicacion",
  features: "/publicar/caracteristicas",
  conditions: "/publicar/condiciones",
  photos: "/publicar/fotos",
  title: "/publicar/titulo",
  owner: "/publicar/tus-datos",
  preview: "/publicar/vista-previa",
};

export function stepIndex(step: PublishStep): number {
  return PUBLISH_STEPS.indexOf(step);
}

// --- Límites de formulario (forma de los datos, no umbrales anti-abuso) --------------

export const TITLE_MIN = 10;
export const TITLE_MAX = 80;
export const DESCRIPTION_MAX = 2000;
export const STREET_MAX = 120;
export const ALLOWED_USE_MAX = 120;
export const NAME_MAX = 60;
export const PRICE_MAX = 999_999_999;
export const EXPENSES_MAX = 99_999_999;
export const AREA_MAX = 100_000;

/** Opciones que muestran los chips. "6" en ambientes significa "6 o más". */
export const ROOM_CHOICES = [1, 2, 3, 4, 5, 6] as const;
export const BEDROOM_CHOICES = [0, 1, 2, 3, 4, 5] as const;
export const BATHROOM_CHOICES = [1, 2, 3, 4] as const;
export const COMMERCIAL_BATHROOM_CHOICES = [0, 1, 2, 3] as const;
export const ADJUSTMENT_MONTH_CHOICES = [1, 2, 3, 4, 6, 12] as const;
export const CONTRACT_MONTH_CHOICES = [6, 12, 24, 36] as const;
export const DEPOSIT_MONTH_CHOICES = [0, 1, 1.5, 2, 3] as const;
export const ADVANCE_MONTH_CHOICES = [0, 1, 2, 3] as const;
/** Tope de lo que se puede escribir con "Otro" en cada campo de meses (los botones son atajos). */
export const ADJUSTMENT_MONTHS_MAX = 24;
export const CONTRACT_MONTHS_MAX = 120;
export const DEPOSIT_MONTHS_MAX = 12;
export const ADVANCE_MONTHS_MAX = 12;

// --- Ayudas ---------------------------------------------------------------------------

const trimmedOrNull = (max: number, message: string) =>
  z
    .string()
    .max(max * 2)
    .nullish()
    .transform((value) => {
      const clean = (value ?? "").replace(/\s+/g, " ").trim();
      return clean === "" ? null : clean;
    })
    .refine((value) => value === null || value.length <= max, message);

const yesNo = z.boolean({ error: "Elegí Sí o No" });

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Elegí una fecha")
  .refine((value) => !Number.isNaN(Date.parse(`${value}T12:00:00Z`)), "Elegí una fecha");

/** Forma de los datos de cada categoría de tipo. */
export type FeatureShape = "housing" | "room" | "commercial";

export function featureShape(type: PropertyType): FeatureShape {
  if (isCommercial(type)) return "commercial";
  return type === "room" ? "room" : "housing";
}

// --- Paso 1: tipo ---------------------------------------------------------------------

export const typeStepSchema = z.object({
  propertyType: z.enum(PROPERTY_TYPES, { error: "Elegí el tipo de propiedad" }),
});

// --- Paso 2: ubicación ----------------------------------------------------------------

/** Caja que contiene a la Argentina continental: descarta coordenadas absurdas. */
const pointSchema = z.object({
  lat: z.number().min(-55.1).max(-21.7),
  lng: z.number().min(-73.6).max(-53.6),
});

export const locationStepSchema = z.object({
  localityId: z.uuid({ error: "Elegí la localidad" }),
  neighborhoodId: z.uuid().nullable(),
  point: pointSchema,
  streetText: trimmedOrNull(STREET_MAX, `La calle tiene que tener hasta ${STREET_MAX} caracteres`),
  showExactAddress: z.boolean(),
});

// --- Paso 3: características -----------------------------------------------------------

const area = z.number().int().min(1, "Revisá la superficie").max(AREA_MAX, "Revisá la superficie");

export const housingFeaturesSchema = z
  .object({
    rooms: z.number({ error: "Elegí los ambientes" }).int().min(1).max(20),
    bedrooms: z.number({ error: "Elegí los dormitorios" }).int().min(0).max(20),
    bathrooms: z.number({ error: "Elegí los baños" }).int().min(1).max(10),
    areaM2: area.nullable(),
    hasGarage: yesNo,
    hasOutdoor: yesNo,
    petsAllowed: yesNo,
    furnished: yesNo,
  })
  .refine((value) => value.bedrooms <= value.rooms, {
    path: ["bedrooms"],
    message: "No puede haber más dormitorios que ambientes",
  });

export const roomFeaturesSchema = z.object({
  bathrooms: z.number({ error: "Elegí los baños" }).int().min(1).max(10),
  areaM2: area.nullable(),
  hasGarage: yesNo,
  hasOutdoor: yesNo,
  petsAllowed: yesNo,
  furnished: yesNo,
});

export const commercialFeaturesSchema = z.object({
  areaM2: z.number({ error: "Escribí la superficie" }).pipe(area),
  bathrooms: z.number({ error: "Elegí los baños" }).int().min(0).max(10),
  hasStorefront: yesNo,
  hasStorage: yesNo,
  allowedUse: trimmedOrNull(
    ALLOWED_USE_MAX,
    `Los rubros tienen que tener hasta ${ALLOWED_USE_MAX} caracteres`,
  ),
});

export function featuresSchemaFor(type: PropertyType) {
  const shape = featureShape(type);
  if (shape === "commercial") return commercialFeaturesSchema;
  if (shape === "room") return roomFeaturesSchema;
  return housingFeaturesSchema;
}

export type HousingFeatures = z.infer<typeof housingFeaturesSchema>;
export type RoomFeatures = z.infer<typeof roomFeaturesSchema>;
export type CommercialFeatures = z.infer<typeof commercialFeaturesSchema>;

// --- Paso 4: condiciones -----------------------------------------------------------------

export const conditionsStepSchema = z
  .object({
    priceAmount: z
      .number({ error: "Escribí el precio" })
      .int()
      .min(1, "Escribí el precio")
      .max(PRICE_MAX, "Revisá el precio"),
    priceCurrency: z.enum(CURRENCIES),
    expensesAmount: z.number().int().min(0).max(EXPENSES_MAX, "Revisá las expensas").nullable(),
    noExpenses: z.boolean(),
    guarantees: z
      .array(z.enum(GUARANTEES))
      .min(1, "Elegí al menos una garantía")
      .transform((values) => [...new Set(values)]),
    /** Nulo: disponible ya. */
    availableFrom: isoDate.nullable(),
    adjustmentMonths: z
      .number()
      .int("Escribí meses enteros")
      .min(1, "Desde 1 mes")
      .max(ADJUSTMENT_MONTHS_MAX, `Hasta ${ADJUSTMENT_MONTHS_MAX} meses`)
      .nullable(),
    adjustmentIndex: z.enum(ADJUSTMENT_INDEXES).nullable(),
    contractMonths: z
      .number()
      .int("Escribí meses enteros")
      .min(1, "Desde 1 mes")
      .max(CONTRACT_MONTHS_MAX, `Hasta ${CONTRACT_MONTHS_MAX} meses`)
      .nullable(),
    depositMonths: z
      .number()
      .min(0, "No puede ser negativo")
      .max(DEPOSIT_MONTHS_MAX, `Hasta ${DEPOSIT_MONTHS_MAX} meses`)
      .multipleOf(0.5, "Escribí meses enteros o medios meses (1, 1,5, 2…)")
      .nullable(),
    advanceMonths: z
      .number()
      .int("Escribí meses enteros")
      .min(0, "No puede ser negativo")
      .max(ADVANCE_MONTHS_MAX, `Hasta ${ADVANCE_MONTHS_MAX} meses`)
      .nullable(),
  })
  .superRefine((value, ctx) => {
    if (value.noExpenses && value.expensesAmount !== null) {
      ctx.addIssue({
        code: "custom",
        path: ["expensesAmount"],
        message: 'Elegí un monto de expensas o "Sin expensas", no los dos',
      });
    }
    if (value.availableFrom !== null && value.availableFrom < dayKey(new Date())) {
      ctx.addIssue({
        code: "custom",
        path: ["availableFrom"],
        message: "La fecha no puede ser anterior a hoy",
      });
    }
  });

export type ConditionsStep = z.infer<typeof conditionsStepSchema>;

// --- Paso 6: título y descripción ------------------------------------------------------------

export const titleStepSchema = z.object({
  title: z
    .string()
    .transform((value) => value.replace(/\s+/g, " ").trim())
    .pipe(
      z
        .string()
        .min(TITLE_MIN, `El título tiene que tener al menos ${TITLE_MIN} caracteres`)
        .max(TITLE_MAX, `El título tiene que tener hasta ${TITLE_MAX} caracteres`),
    ),
  description: z
    .string()
    .max(DESCRIPTION_MAX * 2)
    .nullish()
    .transform((value) => {
      const clean = (value ?? "")
        .replace(/[ \t]+/g, " ")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
      return clean === "" ? null : clean;
    })
    .refine(
      (value) => value === null || value.length <= DESCRIPTION_MAX,
      `La descripción tiene que tener hasta ${DESCRIPTION_MAX} caracteres`,
    ),
});

// --- Paso 7: tus datos ------------------------------------------------------------------------

export const DNI_ERROR_MESSAGE = "Revisá el DNI: son 7 u 8 números, sin puntos";

/** "12.345.678" → "12345678". `null` si no es un DNI válido. */
export function normalizeDni(input: string): string | null {
  const digits = input.replace(/[\s.-]/g, "");
  return /^\d{7,8}$/.test(digits) ? digits.replace(/^0+/, "") || null : null;
}

const personName = (field: string) =>
  z
    .string()
    .transform((value) => value.replace(/\s+/g, " ").trim())
    .pipe(
      z
        .string()
        .min(1, `Escribí tu ${field}`)
        .max(NAME_MAX, `Tu ${field} tiene que tener hasta ${NAME_MAX} caracteres`),
    );

export const ownerStepSchema = z.object({
  firstName: personName("nombre"),
  lastName: personName("apellido"),
  /** Vacío si ya está cargado y la persona no lo cambia. */
  dni: z
    .string()
    .nullish()
    .transform((value, ctx) => {
      if (!value || value.trim() === "") return null;
      const dni = normalizeDni(value);
      if (!dni) {
        ctx.addIssue({ code: "custom", message: DNI_ERROR_MESSAGE });
        return z.NEVER;
      }
      return dni;
    }),
  whatsapp: z.string().transform((value, ctx) => {
    const result = normalizeArPhone(value);
    if (!result.ok) {
      ctx.addIssue({ code: "custom", message: PHONE_ERROR_MESSAGE });
      return z.NEVER;
    }
    return result.e164;
  }),
  hideName: z.boolean(),
});

export type OwnerStepInput = z.input<typeof ownerStepSchema>;

// --- Errores para la pantalla ------------------------------------------------------------------

export type FieldErrors = Record<string, string>;

/** Primer mensaje de cada campo, para mostrarlo debajo del campo. */
export function fieldErrorsFrom(error: z.ZodError): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.length ? issue.path.map(String).join(".") : "_form";
    if (!(key in errors)) errors[key] = issue.message;
  }
  return errors;
}

// --- Progreso de un borrador -----------------------------------------------------------------

type ListingRow = typeof listings.$inferSelect;

export type DraftData = Pick<
  ListingRow,
  | "propertyType"
  | "localityId"
  | "neighborhoodId"
  | "exactPoint"
  | "streetText"
  | "showExactAddress"
  | "rooms"
  | "bedrooms"
  | "bathrooms"
  | "areaM2"
  | "hasGarage"
  | "hasOutdoor"
  | "petsAllowed"
  | "furnished"
  | "attributes"
  | "priceAmount"
  | "priceCurrency"
  | "expensesAmount"
  | "noExpenses"
  | "guarantees"
  | "availableFrom"
  | "adjustmentMonths"
  | "adjustmentIndex"
  | "contractMonths"
  | "depositMonths"
  | "advanceMonths"
  | "title"
  | "description"
>;

export type CommercialAttributes = {
  has_storefront: boolean | null;
  has_storage: boolean | null;
  allowed_use: string | null;
};

export function readCommercialAttributes(attributes: unknown): CommercialAttributes {
  const source =
    attributes && typeof attributes === "object" ? (attributes as Record<string, unknown>) : {};
  return {
    has_storefront: typeof source.has_storefront === "boolean" ? source.has_storefront : null,
    has_storage: typeof source.has_storage === "boolean" ? source.has_storage : null,
    allowed_use: typeof source.allowed_use === "string" ? source.allowed_use : null,
  };
}

/** Lo guardado en el borrador, con la forma que espera el esquema de características. */
export function featuresInput(draft: DraftData): Record<string, unknown> {
  const shape = featureShape(draft.propertyType);
  if (shape === "commercial") {
    const attributes = readCommercialAttributes(draft.attributes);
    return {
      areaM2: draft.areaM2,
      bathrooms: draft.bathrooms,
      hasStorefront: attributes.has_storefront,
      hasStorage: attributes.has_storage,
      allowedUse: attributes.allowed_use,
    };
  }
  const common = {
    bathrooms: draft.bathrooms,
    areaM2: draft.areaM2,
    hasGarage: draft.hasGarage,
    hasOutdoor: draft.hasOutdoor,
    petsAllowed: draft.petsAllowed,
    furnished: draft.furnished,
  };
  return shape === "room" ? common : { ...common, rooms: draft.rooms, bedrooms: draft.bedrooms };
}

export function conditionsInput(draft: DraftData): Record<string, unknown> {
  return {
    priceAmount: draft.priceAmount,
    priceCurrency: draft.priceCurrency,
    expensesAmount: draft.expensesAmount,
    noExpenses: draft.noExpenses,
    guarantees: draft.guarantees,
    availableFrom: draft.availableFrom,
    adjustmentMonths: draft.adjustmentMonths,
    adjustmentIndex: draft.adjustmentIndex,
    contractMonths: draft.contractMonths,
    depositMonths: draft.depositMonths,
    advanceMonths: draft.advanceMonths,
  };
}

export type ProgressContext = {
  /** Fotos confirmadas. */
  readyPhotos: number;
  /** Fotos que se están subiendo ahora (filas `pending` recientes). */
  pendingPhotos: number;
  /** Hay sesión y el perfil tiene nombre, apellido, DNI y WhatsApp. */
  ownerComplete: boolean;
};

export type DraftProgress = {
  complete: Record<PublishStep, boolean>;
  /** Primer paso que falta. Si no falta ninguno, "preview". */
  firstIncomplete: PublishStep;
  /** Listo para confirmar: todo completo y al menos una foto ya confirmada. */
  readyToSubmit: boolean;
};

/**
 * Qué pasos están completos. La disponibilidad de una fecha pasada no invalida un borrador ya
 * cargado (eso se vuelve a revisar al guardar el paso), así que condiciones no mira la fecha acá.
 */
export function draftProgress(draft: DraftData, context: ProgressContext): DraftProgress {
  const conditions = conditionsStepSchema.safeParse(conditionsInput(draft));
  const conditionsOk =
    conditions.success ||
    conditions.error.issues.every((issue) => issue.path[0] === "availableFrom");

  const complete: Record<PublishStep, boolean> = {
    type: true,
    location: draft.localityId !== null && draft.exactPoint !== null,
    features: featuresSchemaFor(draft.propertyType).safeParse(featuresInput(draft)).success,
    conditions: conditionsOk,
    photos: context.readyPhotos + context.pendingPhotos > 0,
    title: titleStepSchema.safeParse({ title: draft.title ?? "", description: draft.description })
      .success,
    owner: context.ownerComplete,
    preview: false,
  };
  const firstIncomplete = PUBLISH_STEPS.find((step) => step !== "preview" && !complete[step]);
  const allDataComplete = firstIncomplete === undefined;
  return {
    complete,
    firstIncomplete: firstIncomplete ?? "preview",
    readyToSubmit: allDataComplete && context.readyPhotos > 0,
  };
}

/** Un paso se puede abrir si todos los anteriores están completos. */
export function canOpenStep(step: PublishStep, progress: DraftProgress): boolean {
  return stepIndex(step) <= stepIndex(progress.firstIncomplete);
}
