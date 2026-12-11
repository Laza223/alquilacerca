/** Cantidades en palabras claras. Puro y sin imports de servidor: sirve también en el cliente. */

/** "1 propiedad" / "2 propiedades". */
export function propertiesText(count: number): string {
  return count === 1 ? "1 propiedad" : `${count} propiedades`;
}

/** "1 propiedad guardada" / "2 propiedades guardadas". */
export function savedPropertiesText(count: number): string {
  return count === 1 ? "1 propiedad guardada" : `${count} propiedades guardadas`;
}

/** "1 publicación" / "2 publicaciones": lo que ve el dueño en su cuenta. */
export function listingsText(count: number): string {
  return count === 1 ? "1 publicación" : `${count} publicaciones`;
}
