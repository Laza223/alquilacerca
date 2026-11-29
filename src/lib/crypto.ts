import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from "node:crypto";

/**
 * Cifrado y huella de datos sensibles (el DNI). Ver docs/designs/moderacion-y-privacidad.md, "DNI".
 *
 * - El cifrado es AES-256-GCM: sin la clave no se puede leer ni modificar sin que se note.
 * - La huella es un HMAC-SHA256: sirve para encontrar repetidos y bloqueados sin guardar el dato.
 * - Las dos claves se derivan (HKDF) de un único secreto de entorno, con etiquetas distintas,
 *   así una nunca sirve para la otra.
 *
 * Formato del texto cifrado: `v1.<iv>.<tag>.<datos>`, cada parte en base64url. El prefijo de
 * versión permite cambiar el algoritmo o la clave más adelante sin perder lo ya guardado.
 */
const VERSION = "v1";
const IV_BYTES = 12;

export type SecretKeys = { encryption: Buffer; fingerprint: Buffer };

export function deriveSecretKeys(secret: string): SecretKeys {
  if (secret.length < 32) throw new Error("El secreto necesita al menos 32 caracteres");
  const derive = (info: string) =>
    Buffer.from(hkdfSync("sha256", secret, "alquilacerca", info, 32));
  return { encryption: derive("dni-encryption-v1"), fingerprint: derive("dni-fingerprint-v1") };
}

export function encryptText(plain: string, keys: SecretKeys): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", keys.encryption, iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv, tag, data]
    .map((part) => (typeof part === "string" ? part : part.toString("base64url")))
    .join(".");
}

/** Devuelve el texto o lanza un error si la clave no corresponde o el dato fue alterado. */
export function decryptText(payload: string, keys: SecretKeys): string {
  const [version, iv, tag, data] = payload.split(".");
  if (version !== VERSION || !iv || !tag || data === undefined) {
    throw new Error("Formato de dato cifrado desconocido");
  }
  const decipher = createDecipheriv("aes-256-gcm", keys.encryption, Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(data, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

/** Huella no reversible y estable: el mismo dato da siempre la misma huella. */
export function fingerprint(value: string, keys: SecretKeys): string {
  return createHmac("sha256", keys.fingerprint).update(value).digest("base64url");
}
