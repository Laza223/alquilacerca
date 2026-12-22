/**
 * Datos de la hoja "Imagen para Instagram" (panel del dueño, pantalla de pago y admin). Salen de
 * la lectura pública, igual que la imagen: así la versión de la dirección coincide con la que arma
 * `/og/propiedad/[código]/[formato]` y nunca se cuela un dato privado.
 */
import { listingSocialShare, type ListingSocialShare } from "@/lib/seo";
import { catalog } from "./public";

/** `null` si el aviso no se ve en el catálogo (pausado, vencido, alquilado o dado de baja). */
export async function getListingSocialShare(code: number): Promise<ListingSocialShare | null> {
  const page = await catalog.listingPage(code);
  return page?.state === "visible" ? listingSocialShare(page.listing) : null;
}
