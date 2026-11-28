"use client";

import { emailOTPClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

/** Cliente de Better Auth para el navegador (mismo dominio, sin baseURL). */
export const authClient = createAuthClient({
  plugins: [emailOTPClient()],
});
