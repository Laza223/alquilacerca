import { expect, test } from "@playwright/test";
import { readEmail, uniqueEmail } from "./helpers";
import { expectNoHorizontalScroll } from "./publish-helpers";

test("las páginas legales cargan y entran a lo ancho del celular", async ({ page }) => {
  for (const [path, heading] of [
    ["/terminos", "Términos y condiciones de AlquilaCerca"],
    ["/privacidad", "Política de privacidad de AlquilaCerca"],
    ["/ayuda", "Ayuda"],
    ["/baja", "Botón de baja de servicio"],
  ] as const) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await expectNoHorizontalScroll(page);
  }
});

test("la portada tiene los botones de arrepentimiento y de baja solo en el pie", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "Arrepentimiento y baja" })).toHaveCount(0);
  const footer = page.getByRole("contentinfo");
  await expect(footer.getByRole("link", { name: "Botón de arrepentimiento" })).toBeVisible();
  await expect(footer.getByRole("link", { name: "Botón de baja de servicio" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Botón de arrepentimiento" })).toHaveCount(1);
});

test("la baja funciona sin sesión, muestra el código y lo manda por email", async ({ page }) => {
  const email = uniqueEmail("e2e-baja");
  await page.goto("/baja");
  await page.getByLabel("Nombre y apellido").fill("Ana Prueba");
  await page.getByLabel("Email de tu cuenta").fill(email);
  await page.getByLabel("Mi cuenta completa").check();
  await expect(page.locator('input[name="cf-turnstile-response"]')).toHaveValue(/.+/, {
    timeout: 20_000,
  });
  await page.getByRole("button", { name: "Pedir la baja" }).click();

  const shown = page.getByTestId("cancellation-code");
  await expect(shown).toHaveText(/BAJA-[2-9A-Z]{6}/);
  const received = await readEmail(email, /Recibimos tu pedido de baja/);
  expect(received.subject).toContain((await shown.textContent())!.trim());
});

test.describe("sin haber elegido sobre las cookies", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("no mide nada hasta que acepta", async ({ page }) => {
    // PostHog descarta a los navegadores automáticos; esto lo hace pasar por uno común.
    await page.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false });
      Object.defineProperty(Navigator.prototype, "userAgentData", { get: () => undefined });
    });
    const measured: string[] = [];
    page.on("request", (request) => {
      if (new URL(request.url()).pathname.startsWith("/ingest")) measured.push(request.url());
    });
    await page.goto("/terminos");
    const banner = page.getByRole("region", { name: "Cookies" });
    await expect(banner).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(measured).toEqual([]);

    await banner.getByRole("button", { name: "Aceptar" }).click();
    await expect(banner).toBeHidden();
    await expect.poll(() => measured.length).toBeGreaterThan(0);
  });

  test("rechazar cierra el aviso, no vuelve solo y se puede reabrir desde el pie", async ({
    page,
  }) => {
    await page.goto("/ayuda");
    const banner = page.getByRole("region", { name: "Cookies" });
    await banner.getByRole("button", { name: "Rechazar" }).click();
    await expect(banner).toBeHidden();
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "Ayuda" })).toBeVisible();
    await expect(banner).toBeHidden();
    await page.getByRole("button", { name: "Preferencias de cookies" }).click();
    await expect(banner).toBeVisible();
  });
});
