"use client";

import { emailOTPClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

/** Cliente de Better Auth para el navegador (mismo dominio, sin baseURL). */
export const authClient = createAuthClient({
  plugins: [emailOTPClient()],
});

/** Mensaje del botón de Google cuando falla: si el servidor frenó por intentos, dice cuánto esperar. */
export function googleErrorMessage(error: { code?: string; message?: string }): string {
  if (error.code === "RATE_LIMITED" && error.message) return error.message;
  return "No pudimos abrir Google. Probá con un código por email.";
}
