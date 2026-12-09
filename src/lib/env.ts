import { z } from "zod";

/**
 * Variables de entorno del servidor, validadas al primer uso.
 * Los nombres están en `.env.example`. Ningún valor vive en el repositorio.
 */
const booleanFlag = z
  .enum(["true", "false", "1", "0"])
  .optional()
  .transform((value) => value === "true" || value === "1");

const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const optionalString = z.preprocess(emptyToUndefined, z.string().min(1).optional());

const serverSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    DATABASE_URL: z.url(),
    BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET necesita al menos 32 caracteres"),
    BETTER_AUTH_URL: z.url(),
    GOOGLE_CLIENT_ID: optionalString,
    GOOGLE_CLIENT_SECRET: optionalString,
    ADMIN_EMAILS: z.string().default(""),
    HASH_SECRET: z.string().min(32, "HASH_SECRET necesita al menos 32 caracteres"),
    EMAIL_TRANSPORT: z.enum(["resend", "console", "file"]).default("console"),
    EMAIL_FILE_DIR: z.string().default(".tmp/emails"),
    EMAIL_FROM: z.string().default("AlquilaCerca <hola@localhost>"),
    RESEND_API_KEY: optionalString,
    TURNSTILE_SECRET_KEY: z.string().min(1),
    SITE_INDEXABLE: booleanFlag,
    /** Clave del cifrado y de la huella del DNI. Si se pierde, los DNI guardados no se leen más. */
    DNI_SECRET_KEY: z.string().min(32, "DNI_SECRET_KEY necesita al menos 32 caracteres"),
    /** Vercel la manda como `Authorization: Bearer …` en cada tarea programada. */
    CRON_SECRET: optionalString,
    /** Cloudflare R2 (fotos). Sin estas cuatro, fuera de producción se usa un almacenamiento local. */
    R2_ACCOUNT_ID: optionalString,
    R2_ACCESS_KEY_ID: optionalString,
    R2_SECRET_ACCESS_KEY: optionalString,
    R2_BUCKET: optionalString,
    LOCAL_STORAGE_DIR: z.string().default(".tmp/storage"),
    /** Mercado Pago. Sin estas dos, fuera de producción se usa Mercado Pago simulado. */
    MERCADOPAGO_ACCESS_TOKEN: optionalString,
    MERCADOPAGO_WEBHOOK_SECRET: optionalString,
    FAKE_MERCADOPAGO_DIR: z.string().default(".tmp/fake-mercadopago"),
    VERCEL_ENV: optionalString,
  })
  .superRefine((env, ctx) => {
    // Con `console` no se manda nada y el email entero, con sus enlaces, queda en los registros.
    if (env.VERCEL_ENV === "production" && env.EMAIL_TRANSPORT !== "resend") {
      ctx.addIssue({
        code: "custom",
        path: ["EMAIL_TRANSPORT"],
        message: "En producción los emails salen por Resend: tiene que valer resend",
      });
    }
    if (env.EMAIL_TRANSPORT === "resend" && !env.RESEND_API_KEY) {
      ctx.addIssue({
        code: "custom",
        path: ["RESEND_API_KEY"],
        message: "Falta RESEND_API_KEY para mandar emails con Resend",
      });
    }
    const r2 = [env.R2_ACCOUNT_ID, env.R2_ACCESS_KEY_ID, env.R2_SECRET_ACCESS_KEY, env.R2_BUCKET];
    if (r2.some(Boolean) && !r2.every(Boolean)) {
      ctx.addIssue({
        code: "custom",
        path: ["R2_BUCKET"],
        message: "R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY y R2_BUCKET van juntas",
      });
    }
    if (Boolean(env.MERCADOPAGO_ACCESS_TOKEN) !== Boolean(env.MERCADOPAGO_WEBHOOK_SECRET)) {
      ctx.addIssue({
        code: "custom",
        path: ["MERCADOPAGO_WEBHOOK_SECRET"],
        message: "MERCADOPAGO_ACCESS_TOKEN y MERCADOPAGO_WEBHOOK_SECRET van juntas",
      });
    }
    if (Boolean(env.GOOGLE_CLIENT_ID) !== Boolean(env.GOOGLE_CLIENT_SECRET)) {
      ctx.addIssue({
        code: "custom",
        path: ["GOOGLE_CLIENT_SECRET"],
        message: "GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET van juntos",
      });
    }
  });

export type ServerEnv = z.infer<typeof serverSchema>;

let cached: ServerEnv | undefined;

export function serverEnv(): ServerEnv {
  if (cached) return cached;
  const parsed = serverSchema.safeParse(process.env);
  if (!parsed.success) {
    const detail = parsed.error.issues
      .map((issue) => `- ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(`Variables de entorno inválidas o faltantes:\n${detail}`);
  }
  cached = parsed.data;
  return cached;
}

/** Variables públicas: Next.js las incrusta en el navegador al compilar. */
export const publicEnv = {
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  turnstileSiteKey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "",
  sentryDsn: process.env.NEXT_PUBLIC_SENTRY_DSN ?? "",
  posthogKey: process.env.NEXT_PUBLIC_POSTHOG_KEY ?? "",
  posthogHost: process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com",
} as const;
