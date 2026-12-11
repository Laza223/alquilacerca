/**
 * Valores de los avisos y cómo se nombran en la interfaz. Sin dependencias de la base:
 * lo usan también los componentes del navegador. Una prueba vigila que coincidan
 * con los enums de `src/db/schema/enums.ts`.
 */
import { PROPERTY_TYPE_SLUGS, type PropertyType } from "@/lib/slugs";

export type { PropertyType };
export const PROPERTY_TYPES = ["apartment", "house", "ph", "room", "shop", "office"] as const;

export const GUARANTEES = ["payslip", "owner_guarantor", "surety_insurance", "negotiable"] as const;
export type Guarantee = (typeof GUARANTEES)[number];

export const ADJUSTMENT_INDEXES = ["ipc", "icl", "other", "negotiable"] as const;
export type AdjustmentIndex = (typeof ADJUSTMENT_INDEXES)[number];

export const CURRENCIES = ["ARS", "USD"] as const;

export const PROPERTY_TYPE_LABELS: Record<
  PropertyType,
  { singular: string; plural: string; short: string; slugWord: string }
> = {
  apartment: {
    singular: "Departamento",
    plural: "Departamentos",
    short: "Depto",
    slugWord: "departamento",
  },
  house: { singular: "Casa", plural: "Casas", short: "Casa", slugWord: "casa" },
  ph: { singular: "PH", plural: "PH", short: "PH", slugWord: "ph" },
  room: {
    singular: "Habitación",
    plural: "Habitaciones",
    short: "Habitación",
    slugWord: "habitacion",
  },
  shop: { singular: "Local", plural: "Locales", short: "Local", slugWord: "local" },
  office: { singular: "Oficina", plural: "Oficinas", short: "Oficina", slugWord: "oficina" },
};

export const GUARANTEE_LABELS: Record<Guarantee, string> = {
  payslip: "Recibo de sueldo",
  owner_guarantor: "Garante propietario",
  surety_insurance: "Seguro de caución",
  negotiable: "A convenir",
};

/** Cómo aparece cada garantía en la dirección (`?garantia=caucion`). */
export const GUARANTEE_SLUGS: Record<Guarantee, string> = {
  payslip: "recibo",
  owner_guarantor: "garante",
  surety_insurance: "caucion",
  negotiable: "a-convenir",
};

export const ADJUSTMENT_INDEX_LABELS: Record<AdjustmentIndex, string> = {
  ipc: "IPC",
  icl: "ICL",
  other: "Otro índice",
  negotiable: "A convenir",
};

/** Locales y oficinas: no tienen ambientes ni mascotas, y piden superficie. */
export function isCommercial(type: PropertyType): boolean {
  return type === "shop" || type === "office";
}

export function propertyTypeFromSlug(slug: string): PropertyType | null {
  for (const type of PROPERTY_TYPES) {
    if (PROPERTY_TYPE_SLUGS[type] === slug) return type;
  }
  return null;
}

export function guaranteeFromSlug(slug: string): Guarantee | null {
  for (const value of GUARANTEES) {
    if (GUARANTEE_SLUGS[value] === slug) return value;
  }
  return null;
}

/** "2 ambientes" en tarjetas; "Monoambiente" para 1. */
export function roomsLabel(rooms: number | null): string | null {
  if (!rooms) return null;
  return rooms === 1 ? "Monoambiente" : `${rooms} ambientes`;
}
