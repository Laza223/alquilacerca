/**
 * Favoritos, alertas y Mi cuenta, a 360 píxeles (M4, criterios 10 y 11, P-40 a P-43 y P-55).
 * La tarea de alertas se llama como la llama Vercel, con `CRON_SECRET`.
 */
import { expect, test, type Page } from "@playwright/test";
import { query } from "./catalog-db";
import { countEmailsTo, readEmail, readLoginCode, requestCode, uniqueEmail } from "./helpers";

async function signIn(page: Page, email: string, back: string) {
  await page.goto(`/ingresar/codigo?volver=${encodeURIComponent(back)}`);
  await requestCode(page, email);
  await page.getByLabel("Código de 6 números").fill(await readLoginCode(email));
  await page.waitForURL(`**${back}`);
}

async function alertActive(email: string): Promise<boolean | undefined> {
  const [row] = await query<{ is_active: boolean }>(
    `select s.is_active from saved_searches s join "user" u on u.id = s.user_id
     where u.email = $1`,
    [email],
  );
  return row?.is_active;
}

const cronHeaders = () => ({ Authorization: `Bearer ${process.env.CRON_SECRET}` });

test("favorito, alerta desde el listado, email de la tarea, baja y perfil", async ({
  page,
  request,
}) => {
  test.setTimeout(180_000);
  const email = uniqueEmail("e2e-cuenta");
  await signIn(page, email, "/buenos-aires/lujan");

  // Favorito desde la tarjeta (P-41).
  const heart = page.getByRole("button", { name: /^Guardar / }).first();
  const label = (await heart.getAttribute("aria-label"))!.replace(/^Guardar /, "");
  await heart.click();
  await expect(
    page.getByRole("button", { name: `Quitar ${label} de favoritos` }).first(),
  ).toHaveAttribute("aria-pressed", "true");

  // Alerta desde el listado (P-63), una vez por día.
  await page.getByTestId("alert-button").first().click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByTestId("alert-criteria")).toContainText("Alquileres en Luján");
  await sheet.getByRole("radio", { name: "Una vez por día" }).click();
  await sheet.getByRole("button", { name: "Crear alerta" }).click();
  await expect(sheet).toContainText("Listo, te vamos a avisar");
  await page.keyboard.press("Escape");

  // P-40 resume lo guardado.
  await page.goto("/mi-cuenta");
  await expect(page.getByRole("main")).toContainText("1 aviso guardado");
  await expect(page.getByRole("main")).toContainText("1 alerta");

  await page.goto("/mi-cuenta/favoritos");
  await expect(page.getByRole("button", { name: `Quitar ${label} de favoritos` })).toBeVisible();

  // P-42: pausar y reactivar.
  await page.goto("/mi-cuenta/alertas");
  await expect(page.getByRole("main")).toContainText("Una vez por día");
  await page.getByRole("switch", { name: "Pausar alerta" }).click();
  await expect(page.getByRole("switch", { name: "Reactivar alerta" })).toBeVisible();
  await expect.poll(() => alertActive(email)).toBe(false);
  await page.getByRole("switch", { name: "Reactivar alerta" }).click();
  await expect.poll(() => alertActive(email)).toBe(true);

  // La tarea diaria: sin el secreto no corre; con el secreto manda un solo email aunque corra dos veces.
  await query(
    `update saved_searches set created_at = now() - interval '400 days'
     where user_id = (select id from "user" where email = $1)`,
    [email],
  );
  expect((await request.get("/api/cron/send-alert-digests")).status()).toBe(401);
  const first = await request.get("/api/cron/send-alert-digests", { headers: cronHeaders() });
  expect(first.status()).toBe(200);
  const alertEmail = await readEmail(email, /en Luján/);
  const sent = await countEmailsTo(email);
  await request.get("/api/cron/send-alert-digests", { headers: cronHeaders() });
  expect(await countEmailsTo(email)).toBe(sent);

  // P-55: abrir el enlace de baja no cambia nada; confirmar sí, y el enlace no sirve dos veces.
  const unsubscribe = /\/a\/[A-Za-z0-9_-]+/.exec(alertEmail.text)?.[0];
  expect(unsubscribe).toBeTruthy();
  await page.goto(unsubscribe!);
  await expect(
    page.getByRole("heading", { name: "¿Te damos de baja de esta alerta?" }),
  ).toBeVisible();
  expect(await alertActive(email)).toBe(true);
  await page.getByRole("button", { name: "Darme de baja" }).click();
  await expect(page.getByTestId("one-tap-result")).toContainText("Te diste de baja");
  expect(await alertActive(email)).toBe(false);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Este enlace venció o ya se usó" })).toBeVisible();

  // Borrar la alerta.
  await page.goto("/mi-cuenta/alertas");
  await page.getByRole("button", { name: "Borrar" }).click();
  await expect.poll(() => alertActive(email)).toBeUndefined();
  await expect(page.getByRole("main")).not.toContainText("Alquileres en Luján");

  // P-43: perfil sin DNI.
  await page.goto("/mi-cuenta/perfil");
  await expect(page.getByTestId("dni-status")).toContainText("No lo cargaste");
  await page.getByRole("textbox", { name: /^Nombre/ }).fill("Ana");
  await page.getByRole("textbox", { name: /^WhatsApp/ }).fill("2323 1234");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Revisá el teléfono");
  await page.getByRole("textbox", { name: /^WhatsApp/ }).fill("2323 456789");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText(
    "Listo, guardamos tus datos.",
  );
});
