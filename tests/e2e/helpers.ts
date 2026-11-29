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

/** Completa el email y pide el código, esperando a que pase la verificación de prueba. */
export async function requestCode(page: Page, email: string) {
  await page.getByLabel("Tu email").fill(email);
  // La clave de prueba de Turnstile pasa sola; esperamos a que entregue el token.
  await expect(page.locator('input[name="cf-turnstile-response"]')).toHaveValue(/.+/, {
    timeout: 20_000,
  });
  await page.getByRole("button", { name: "Recibir código" }).click();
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

/** Ingresa con el código por email dentro de la hoja de login (P-62) que ya está abierta. */
export async function signInFromSheet(page: Page, email: string) {
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Tu email").fill(email);
  await expect(sheet.locator('input[name="cf-turnstile-response"]')).toHaveValue(/.+/, {
    timeout: 20_000,
  });
  await sheet.getByRole("button", { name: "Recibir código" }).click();
  const code = await readLoginCode(email);
  await sheet.getByLabel("Código de 6 números").fill(code);
}

/** Espera a que la verificación de prueba de la hoja abierta entregue su token. */
export async function waitForSheetTurnstile(page: Page) {
  await expect(page.getByRole("dialog").locator('input[name="cf-turnstile-response"]')).toHaveValue(
    /.+/,
    { timeout: 20_000 },
  );
}
