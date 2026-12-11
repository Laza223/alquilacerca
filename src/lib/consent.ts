/**
 * Elección sobre las cookies de medición. Hasta que la persona acepta, no se carga nada de
 * medición (ver /privacidad, "Cookies").
 */
export type Consent = "accepted" | "rejected";

export const CONSENT_COOKIE = "ac_consent";
export const CONSENT_CHANGED_EVENT = "ac:consent-changed";
export const CONSENT_OPEN_EVENT = "ac:consent-open";
const SIX_MONTHS_SECONDS = 60 * 60 * 24 * 182;

export function parseConsent(cookies: string): Consent | null {
  const value = cookies
    .split("; ")
    .find((cookie) => cookie.startsWith(`${CONSENT_COOKIE}=`))
    ?.slice(CONSENT_COOKIE.length + 1);
  return value === "accepted" || value === "rejected" ? value : null;
}

export function readConsent(): Consent | null {
  return typeof document === "undefined" ? null : parseConsent(document.cookie);
}

export function saveConsent(value: Consent): void {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${CONSENT_COOKIE}=${value}; Path=/; Max-Age=${SIX_MONTHS_SECONDS}; SameSite=Lax${secure}`;
  window.dispatchEvent(new Event(CONSENT_CHANGED_EVENT));
}
