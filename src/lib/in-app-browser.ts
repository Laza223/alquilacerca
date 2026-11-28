/**
 * Navegadores internos de Facebook e Instagram. Ahí Google no deja iniciar sesión,
 * así que el login muestra primero el código por email (docs/designs/flujos.md, sección 4).
 */
export type InAppBrowser = "instagram" | "facebook";

export function detectInAppBrowser(userAgent: string | null | undefined): InAppBrowser | null {
  if (!userAgent) return null;
  if (/\bInstagram\b/i.test(userAgent)) return "instagram";
  if (/\b(FBAN|FBAV|FB_IAB|FB4A|FBIOS|FBSS)\b/.test(userAgent)) return "facebook";
  return null;
}

export function inAppBrowserName(browser: InAppBrowser): string {
  return browser === "instagram" ? "Instagram" : "Facebook";
}
