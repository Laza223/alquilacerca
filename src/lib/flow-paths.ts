import { PUBLISH_STEP_PATHS } from "@/modules/listings/validation";

const QUIZ_PATHS: ReadonlySet<string> = new Set(Object.values(PUBLISH_STEP_PATHS));

/**
 * Pantallas donde alguien está completando algo (los pasos del quiz de publicar, el ingreso y la
 * edición de un aviso): ahí no se muestra el pie. Con la barra fija de abajo, el pie sumaba un
 * montón de scroll y hacía perder de vista el campo que se estaba llenando.
 *
 * Se queda el pie en la portada de publicar, en el plan y el pago, en renovar y destacar, y en el
 * resto del sitio: los botones de arrepentimiento y de baja tienen que estar a mano donde se cobra.
 */
export function hidesFooter(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (QUIZ_PATHS.has(path)) return true;
  if (path === "/ingresar" || path.startsWith("/ingresar/")) return true;
  return /^\/mi-cuenta\/avisos\/[^/]+\/editar(\/|$)/.test(path);
}
