import { createHmac, randomBytes } from "node:crypto";

/**
 * Huella no reversible de un dato (email, dispositivo, IP) con un secreto.
 * Sirve para contar y comparar sin guardar el dato en claro.
 */
export function keyedHash(value: string, secret: string): string {
  return createHmac("sha256", secret).update(value).digest("base64url");
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}
