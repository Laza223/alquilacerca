import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { expect, type Page } from "@playwright/test";

const EMAIL_DIR = process.env.EMAIL_FILE_DIR ?? ".tmp/emails";

type StoredEmail = { to: string; subject: string; text: string };

export function uniqueEmail(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
}

async function emailsTo(to: string): Promise<StoredEmail[]> {
  const files = await readdir(EMAIL_DIR).catch(() => [] as string[]);
  const emails = await Promise.all(
    files.map(
      async (f) => JSON.parse(await readFile(path.join(EMAIL_DIR, f), "utf8")) as StoredEmail,
    ),
  );
  return emails.filter((e) => e.to === to);
}

export async function countEmailsTo(to: string) {
  return (await emailsTo(to)).length;
}

/** Espera el email con el código y lo devuelve. */
export async function readLoginCode(to: string): Promise<string> {
  let code: string | undefined;
  await expect
    .poll(
      async () => {
        const subject = (await emailsTo(to)).at(-1)?.subject ?? "";
        code = /(\d{6}) es tu código/.exec(subject)?.[1];
        return code;
      },
      { timeout: 15_000 },
    )
    .toBeTruthy();
  return code as string;
}

const pagesWithOwnIp = new WeakSet<Page>();

/**
 * Cada página que ingresa se presenta con su propia IP. Better Auth limita los ingresos por IP
 * (solo con el sitio compilado, como en CI) y toda la suite sale de la misma máquina: sin esto,
 * las pruebas se frenan entre sí con un 429. El límite del sitio no cambia. En Vercel este
 * encabezado lo escribe la plataforma, así que un visitante no puede usarlo para saltearlo.
 */
async function assignOwnIp(page: Page) {
  if (pagesWithOwnIp.has(page)) return;
  pagesWithOwnIp.add(page);
  const octet = () => Math.floor(Math.random() * 254) + 1;
  const ip = `10.${octet()}.${octet()}.${octet()}`;
  await page.route("**/api/auth/**", (route) =>
    route.continue({ headers: { ...route.request().headers(), "x-forwarded-for": ip } }),
  );
}

/** Completa el email y pide el código, esperando a que pase la verificación de prueba. */
export async function requestCode(page: Page, email: string) {
  await assignOwnIp(page);
  await page.getByLabel("Tu email").fill(email);
  // La clave de prueba de Turnstile pasa sola; esperamos a que entregue el token.
  await expect(page.locator('input[name="cf-turnstile-response"]')).toHaveValue(/.+/, {
    timeout: 20_000,
  });
  await page.getByRole("button", { name: "Enviar código de acceso" }).click();
}

/** Espera el último email a `to` cuyo asunto coincide y lo devuelve. */
export async function readEmail(to: string, subject: RegExp): Promise<StoredEmail> {
  let found: StoredEmail | undefined;
  await expect
    .poll(
      async () => {
        found = (await emailsTo(to)).filter((email) => subject.test(email.subject)).at(-1);
        return found;
      },
      { timeout: 15_000 },
    )
    .toBeTruthy();
  return found as StoredEmail;
}

/**
 * Escribe el código que llegó por email y espera la respuesta del ingreso: si el servidor lo
 * rechaza, la prueba falla acá con el estado y no más adelante esperando otra pantalla.
 */
export async function enterLoginCode(page: Page, email: string) {
  const code = await readLoginCode(email);
  const signIn = page.waitForResponse((response) =>
    response.url().includes("/api/auth/sign-in/email-otp"),
  );
  await page.getByLabel("Código de 6 números").fill(code);
  expect((await signIn).status(), "ingreso con el código").toBe(200);
}

/** Ingresa con el código por email dentro de la hoja de login (P-62) que ya está abierta. */
export async function signInFromSheet(page: Page, email: string) {
  await assignOwnIp(page);
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Tu email").fill(email);
  await expect(sheet.locator('input[name="cf-turnstile-response"]')).toHaveValue(/.+/, {
    timeout: 20_000,
  });
  await sheet.getByRole("button", { name: "Enviar código de acceso" }).click();
  await enterLoginCode(page, email);
}

/** Espera a que la verificación de prueba de la hoja abierta entregue su token. */
export async function waitForSheetTurnstile(page: Page) {
  await expect(page.getByRole("dialog").locator('input[name="cf-turnstile-response"]')).toHaveValue(
    /.+/,
    { timeout: 20_000 },
  );
}

/** El admin que crea la siembra local. */
export const ADMIN_EMAIL = "admin@alquilacerca.test";

export async function signIn(page: Page, email: string, back: string) {
  await page.goto(`/ingresar/codigo?volver=${encodeURIComponent(back)}`);
  // El email del admin es fijo: en `.tmp/emails` quedan sus códigos de corridas anteriores.
  // Hay que esperar el email nuevo antes de leer el código, o se lee uno viejo.
  const before = await countEmailsTo(email);
  await requestCode(page, email);
  await expect.poll(() => countEmailsTo(email), { timeout: 15_000 }).toBeGreaterThan(before);
  await enterLoginCode(page, email);
  await page.waitForURL(`**${back}`);
}
