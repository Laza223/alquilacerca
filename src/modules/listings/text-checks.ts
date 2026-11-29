/**
 * Detectores de texto para los controles antes de cobrar
 * (ver docs/designs/moderacion-y-privacidad.md, "Controles antes de cobrar").
 *
 * - Palabras de inmobiliaria: la lista viene de `app_settings` (`broker_keywords`).
 * - Datos de contacto: teléfonos, emails, enlaces y, si el dueño no activó "Mostrar la dirección
 *   exacta", calle y altura.
 *
 * Son heurísticas: un falso positivo manda el aviso a revisión (no lo bloquea), y un falso
 * negativo lo puede atrapar un reporte. Las pruebas en `tests/unit/text-checks.test.ts`
 * documentan qué se detecta y qué no.
 */

/** Minúsculas y sin tildes, para comparar sin importar cómo se escribió. */
export function normalizeForMatch(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Palabras de la lista que aparecen como palabra entera (también en plural). */
export function findBrokerKeywords(text: string, keywords: readonly string[]): string[] {
  const haystack = normalizeForMatch(text);
  const found: string[] = [];
  for (const keyword of keywords) {
    const needle = normalizeForMatch(keyword).trim().replace(/\s+/g, " ");
    if (!needle) continue;
    const pattern = new RegExp(
      `(^|[^a-z0-9])${escapeRegExp(needle).replace(/ /g, "\\s+")}(e?s)?(?=$|[^a-z0-9])`,
    );
    if (pattern.test(haystack)) found.push(keyword);
  }
  return found;
}

export type ContactFinding = "phone" | "email" | "link" | "address";

const MONEY_BEFORE = /(\$|us\$|u\$s|usd|ars)\s*$/;
const UNIT_AFTER = /^\s*(m2|m²|mts|metros|pesos|dolares|usd|ars)/;
const YEAR_RANGE = /^(19|20)\d{2}\D+(19|20)\d{2}$/;

function hasPhone(text: string): boolean {
  const candidates = text.matchAll(/\+?\d[\d\s().-]{6,}\d/g);
  for (const match of candidates) {
    const raw = match[0];
    const digits = raw.replace(/\D/g, "");
    if (digits.length < 8 || digits.length > 15) continue;
    const start = match.index ?? 0;
    const before = text.slice(Math.max(0, start - 5), start);
    const after = text.slice(start + raw.length, start + raw.length + 8);
    if (MONEY_BEFORE.test(before) || UNIT_AFTER.test(after)) continue;
    if (YEAR_RANGE.test(raw.trim())) continue;
    return true;
  }
  return false;
}

function hasEmail(text: string): boolean {
  return (
    /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/.test(text) || /(^|[^a-z])arroba([^a-z]|$)/.test(text)
  );
}

const TLDS = "com|net|org|ar|io|me|info|online|site|link|ly|app|co|tk|store|shop|page";

function hasLink(text: string): boolean {
  if (/https?:\/\//.test(text) || /(^|[^a-z0-9])www\./.test(text)) return true;
  if (
    new RegExp(`(^|[^a-z0-9@.])[a-z0-9-]{2,}\\.(${TLDS})(\\.[a-z]{2})?(?=$|[^a-z0-9])`).test(text)
  ) {
    return true;
  }
  // Usuarios de redes ("@mi.inmobiliaria"), que no son parte de un email.
  return /(^|\s)@[a-z0-9_.]{3,}/.test(text);
}

const STREET_PREFIX = "calle|av|avda|avenida|pasaje|pje|boulevard|bulevar|bv|diagonal|diag";

function hasAddress(text: string, streetText: string | null): boolean {
  // "Av. Mitre 1234", "calle 9 de Julio 456".
  if (
    new RegExp(
      `(^|[^a-z])(${STREET_PREFIX})\\.?\\s+[a-z0-9][a-z0-9 .']{0,40}?\\s\\d{1,5}(?=$|[^\\d])`,
    ).test(text)
  ) {
    return true;
  }
  // "Mitre al 1200". Se ignoran años ("actualizado al 2025").
  for (const match of text.matchAll(/(^|[^a-z])[a-z]{3,}\s+al\s+(\d{3,5})(?=$|[^\d])/g)) {
    const height = Number(match[2]);
    if (height < 1990 || height > 2040) return true;
  }
  // La calle que el dueño cargó en el paso de ubicación.
  if (streetText) {
    const street = normalizeForMatch(streetText).replace(/\s+/g, " ").trim();
    if (street.length >= 5 && text.replace(/\s+/g, " ").includes(street)) return true;
  }
  return false;
}

export type ContactCheckOptions = {
  /** La calle privada del aviso. */
  streetText: string | null;
  /** El dueño activó "Mostrar la dirección exacta": la dirección en el texto está permitida. */
  allowAddress: boolean;
};

export function findContactData(text: string, options: ContactCheckOptions): ContactFinding[] {
  const haystack = normalizeForMatch(text);
  const found: ContactFinding[] = [];
  if (hasPhone(haystack)) found.push("phone");
  if (hasEmail(haystack)) found.push("email");
  if (hasLink(haystack)) found.push("link");
  if (!options.allowAddress && hasAddress(haystack, options.streetText)) found.push("address");
  return found;
}
