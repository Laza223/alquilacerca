/**
 * Datos de quien presta el servicio, para los textos legales y el pie (Ley 24.240, art. 8).
 * Salen de variables de entorno: el repositorio es público y no los lleva. Sin cargar, la página
 * lo dice en vez de inventar un dato.
 */
export const LEGAL_ENV_NAMES = {
  name: "LEGAL_OWNER_NAME",
  cuit: "LEGAL_CUIT",
  taxStatus: "LEGAL_TAX_STATUS",
  address: "LEGAL_ADDRESS",
  email: "LEGAL_CONTACT_EMAIL",
  hours: "LEGAL_SUPPORT_HOURS",
} as const;

export type LegalIdentity = Record<keyof typeof LEGAL_ENV_NAMES, string>;

export const MISSING_LEGAL_DATA = "(dato en trámite)";

type Env = Record<string, string | undefined>;

export function legalIdentity(env: Env = process.env): LegalIdentity {
  const read = (name: string) => env[name]?.trim() || MISSING_LEGAL_DATA;
  return {
    name: read(LEGAL_ENV_NAMES.name),
    cuit: read(LEGAL_ENV_NAMES.cuit),
    taxStatus: read(LEGAL_ENV_NAMES.taxStatus),
    address: read(LEGAL_ENV_NAMES.address),
    email: read(LEGAL_ENV_NAMES.email),
    hours: read(LEGAL_ENV_NAMES.hours),
  };
}

/** El email de atención, o `null` si todavía no está cargado (para no armar un `mailto:` roto). */
export function contactEmail(env: Env = process.env): string | null {
  return env[LEGAL_ENV_NAMES.email]?.trim() || null;
}
