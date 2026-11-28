import { listingPath, type PropertyType } from "@/lib/slugs";
import { isCommercial, PROPERTY_TYPE_LABELS } from "./labels";

type PathInput = {
  code: number;
  propertyType: PropertyType;
  rooms: number | null;
  localityName: string;
  neighborhoodName: string | null;
};

/**
 * Dirección de la ficha: tipo, ambientes, localidad y barrio, más el código.
 * Nunca el título libre ni la calle (ver docs/designs/seo.md, "Reglas de las direcciones").
 */
export function buildListingPath(input: PathInput): string {
  const parts: string[] = [PROPERTY_TYPE_LABELS[input.propertyType].slugWord];
  if (input.rooms && !isCommercial(input.propertyType) && input.propertyType !== "room") {
    parts.push(input.rooms === 1 ? "monoambiente" : `${input.rooms} ambientes`);
  }
  parts.push(input.localityName);
  if (input.neighborhoodName) parts.push(input.neighborhoodName);
  return listingPath(parts.join(" "), input.code);
}
