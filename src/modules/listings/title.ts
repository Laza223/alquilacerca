/**
 * Título propuesto para un aviso (ver docs/plan/m2-publicacion.md, tarea 6): tipo, ambientes,
 * barrio (o localidad) y una condición destacada. El dueño lo puede editar.
 *
 * "Depto 2 ambientes en Centro, con cochera" · "Local en Centro, con vidriera".
 */
import { featureShape, TITLE_MAX } from "./validation";
import { PROPERTY_TYPE_LABELS, type PropertyType } from "./labels";

export type TitleInput = {
  propertyType: PropertyType;
  rooms: number | null;
  neighborhoodName: string | null;
  localityName: string | null;
  noExpenses: boolean;
  hasGarage: boolean;
  hasOutdoor: boolean;
  petsAllowed: boolean | null;
  furnished: boolean | null;
  hasStorefront: boolean | null;
  hasStorage: boolean | null;
};

const FEMININE: ReadonlySet<PropertyType> = new Set(["house", "room", "office"]);

function highlightsFor(input: TitleInput): string[] {
  const shape = featureShape(input.propertyType);
  if (shape === "commercial") {
    return [
      input.hasStorefront ? "con vidriera" : null,
      input.hasStorage ? "con depósito" : null,
      input.noExpenses ? "sin expensas" : null,
      input.hasGarage ? "con cochera" : null,
    ].filter((value): value is string => value !== null);
  }
  return [
    input.noExpenses ? "sin expensas" : null,
    input.hasGarage ? "con cochera" : null,
    input.petsAllowed ? "acepta mascotas" : null,
    input.hasOutdoor ? "con patio o balcón" : null,
    input.furnished ? (FEMININE.has(input.propertyType) ? "amoblada" : "amoblado") : null,
  ].filter((value): value is string => value !== null);
}

function roomsPart(input: TitleInput): string | null {
  if (featureShape(input.propertyType) !== "housing" || !input.rooms) return null;
  if (input.rooms === 1) return "monoambiente";
  return input.rooms >= 6 ? "6 o más ambientes" : `${input.rooms} ambientes`;
}

export function proposeTitle(input: TitleInput): string {
  const head = [PROPERTY_TYPE_LABELS[input.propertyType].short, roomsPart(input)]
    .filter(Boolean)
    .join(" ");
  const place = input.neighborhoodName?.trim() || input.localityName?.trim() || null;
  const highlight = highlightsFor(input)[0] ?? null;

  const candidates = [
    [head, place && `en ${place}`].filter(Boolean).join(" ") + (highlight ? `, ${highlight}` : ""),
    [head, place && `en ${place}`].filter(Boolean).join(" "),
    head,
  ];
  return candidates.find((candidate) => candidate.length <= TITLE_MAX) ?? head.slice(0, TITLE_MAX);
}
