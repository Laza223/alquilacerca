import { readdir, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { appSettings, emailLog, user, userProfiles } from "@/db/schema";
import { serverEnv } from "@/lib/env";
import { createAuth } from "@/modules/auth/auth";
import { testDb, truncate } from "./helpers";

const db = testDb();
const env = serverEnv();
const EMAIL_DIR = env.EMAIL_FILE_DIR;
const BASE = "http://localhost:3000/api/auth";

let turnstileOk = true;
const auth = createAuth({
  env,
  db,
  siteUrl: "http://localhost:3000",
  verifyTurnstile: async (token) => turnstileOk && token === "token-valido",
});

async function post(pathname: string, body: unknown, headers: Record<string, string> = {}) {
  return auth.handler(
    new Request(`${BASE}${pathname}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
        "x-forwarded-for": "203.0.113.7",
        ...headers,
      },
      body: JSON.stringify(body),
    }),
  );
}

function requestCode(email: string, headers: Record<string, string> = {}) {
  return post(
    "/email-otp/send-verification-otp",
    { email, type: "sign-in" },
    { "x-turnstile-token": "token-valido", ...headers },
  );
}

async function sentEmails(to: string) {
  const files = await readdir(EMAIL_DIR).catch(() => [] as string[]);
  const emails = await Promise.all(
    files.map(
      async (f) =>
        JSON.parse(await readFile(path.join(EMAIL_DIR, f), "utf8")) as {
          to: string;
          subject: string;
          text: string;
        },
    ),
  );
  return emails.filter((e) => e.to === to);
}

async function lastCode(to: string) {
  const emails = await sentEmails(to);
  const match = /(\d{6}) es tu código/.exec(emails.at(-1)?.subject ?? "");
  if (!match?.[1]) throw new Error(`No llegó el código a ${to}`);
  return match[1];
}

async function signInWithCode(email: string) {
  const response = await requestCode(email, { cookie: `ac_device=${email}` });
  expect(response.status).toBe(200);
  const otp = await lastCode(email);
  const signIn = await post("/sign-in/email-otp", { email, otp });
  expect(signIn.status).toBe(200);
  const [row] = await db.select().from(user).where(eq(user.email, email));
  if (!row) throw new Error("No se creó el usuario");
  const [profile] = await db.select().from(userProfiles).where(eq(userProfiles.userId, row.id));
  return { user: row, profile, signIn };
}

beforeAll(async () => {
  await truncate(db, ["app_settings"]);
  await db.insert(appSettings).values([
    { key: "otp_limit_email", value: { max: 3, windowMinutes: 60 } },
    { key: "otp_limit_device", value: { max: 50, windowMinutes: 60 } },
  ]);
});

beforeEach(async () => {
  turnstileOk = true;
  await truncate(db, ["user", "rate_limits", "email_log", "verification"]);
  await rm(EMAIL_DIR, { recursive: true, force: true });
});

afterAll(async () => {
  await rm(EMAIL_DIR, { recursive: true, force: true });
  await db.$client.end();
});

describe("login con código por email", () => {
  it("manda el código, crea la cuenta y su perfil al primer ingreso", async () => {
    const { user: created, profile, signIn } = await signInWithCode("inquilina@example.com");
    expect(created.emailVerified).toBe(true);
    expect(profile?.role).toBe("user");
    expect(signIn.headers.get("set-cookie")).toContain("better-auth.session_token");

    const [log] = await db
      .select()
      .from(emailLog)
      .where(eq(emailLog.toEmail, "inquilina@example.com"));
    expect(log?.template).toBe("login_code");
    const [email] = await sentEmails("inquilina@example.com");
    expect(email?.text).toContain("AlquilaCerca nunca te lo va a pedir");
  });

  it("el email de la lista de admins entra con rol admin y otro con rol user (criterio 7)", async () => {
    const admin = await signInWithCode("admin@alquilacerca.test");
    const other = await signInWithCode("dueno@example.com");
    expect(admin.profile?.role).toBe("admin");
    expect(other.profile?.role).toBe("user");
  });

  it("rechaza un código incorrecto", async () => {
    await requestCode("persona@example.com");
    const response = await post("/sign-in/email-otp", {
      email: "persona@example.com",
      otp: "000000",
    });
    expect(response.status).toBeGreaterThanOrEqual(400);
  });

  it("sin verificación anti-bot no manda el código", async () => {
    const missing = await post("/email-otp/send-verification-otp", {
      email: "bot@example.com",
      type: "sign-in",
    });
    turnstileOk = false;
    const failed = await requestCode("bot@example.com");
    expect(missing.status).toBe(403);
    expect(failed.status).toBe(403);
    expect(await sentEmails("bot@example.com")).toHaveLength(0);
  });

  it("por encima del límite responde que espere y no manda más emails (criterio 5)", async () => {
    const statuses = [];
    for (let i = 0; i < 5; i++) statuses.push((await requestCode("apurada@example.com")).status);
    expect(statuses).toEqual([200, 200, 200, 429, 429]);
    expect(await sentEmails("apurada@example.com")).toHaveLength(3);

    const blocked = await requestCode("apurada@example.com");
    const body = (await blocked.json()) as { code?: string; message?: string };
    expect(body.code).toBe("RATE_LIMITED");
    // Al principio de la ventana la espera es de una hora entera: "1 hora".
    expect(body.message).toMatch(/Probá de nuevo en \d+ (minutos?|horas?)\./);
  });

  it("limita también por dispositivo", async () => {
    await db
      .update(appSettings)
      .set({ value: { max: 2, windowMinutes: 60 } })
      .where(eq(appSettings.key, "otp_limit_device"));
    try {
      const device = { cookie: "ac_device=mismo-telefono" };
      const statuses = [];
      for (const email of ["a@example.com", "b@example.com", "c@example.com"]) {
        statuses.push((await requestCode(email, device)).status);
      }
      expect(statuses).toEqual([200, 200, 429]);
      expect(await sentEmails("c@example.com")).toHaveLength(0);
    } finally {
      await db
        .update(appSettings)
        .set({ value: { max: 50, windowMinutes: 60 } })
        .where(eq(appSettings.key, "otp_limit_device"));
    }
  });

  it("solo acepta pedidos de código para iniciar sesión", async () => {
    const response = await post(
      "/email-otp/send-verification-otp",
      { email: "x@example.com", type: "forget-password" },
      { "x-turnstile-token": "token-valido" },
    );
    expect(response.status).toBe(400);
  });
});
