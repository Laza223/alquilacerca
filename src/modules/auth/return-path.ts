/**
 * Ruta a la que se vuelve después de iniciar sesión. Solo rutas internas del sitio:
 * nunca otra web (evita redirecciones abiertas).
 */
export function safeReturnPath(value: string | null | undefined, fallback = "/"): string {
  if (!value) return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f]/.test(value)) return fallback;
  try {
    const url = new URL(value, "https://alquilacerca.invalid");
    if (url.origin !== "https://alquilacerca.invalid") return fallback;
    if (url.pathname.startsWith("/ingresar")) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}
