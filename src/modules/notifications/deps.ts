import { getDb, type Database } from "@/db/client";
import { serverEnv, type ServerEnv } from "@/lib/env";
import { parseAdminEmails } from "@/modules/auth/roles";
import type { EmailTransportConfig } from "./send-email";

export function emailTransportFrom(env: ServerEnv): EmailTransportConfig {
  if (env.EMAIL_TRANSPORT === "resend") {
    return { kind: "resend", apiKey: env.RESEND_API_KEY ?? "", from: env.EMAIL_FROM };
  }
  if (env.EMAIL_TRANSPORT === "file")
    return { kind: "file", dir: env.EMAIL_FILE_DIR, from: env.EMAIL_FROM };
  return { kind: "console", from: env.EMAIL_FROM };
}

/** Lo que necesita un módulo para mandar emails. Las pruebas arman el suyo. */
export type NotificationDeps = {
  db: Database;
  transport: EmailTransportConfig;
  siteUrl: string;
  adminEmails: readonly string[];
};

export function notificationDeps(): NotificationDeps {
  const env = serverEnv();
  return {
    db: getDb(),
    transport: emailTransportFrom(env),
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? env.BETTER_AUTH_URL,
    adminEmails: [...parseAdminEmails(env.ADMIN_EMAILS)],
  };
}
