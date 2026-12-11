import { expect, test } from "@playwright/test";
import { countEmailsTo, enterLoginCode, readLoginCode, requestCode, uniqueEmail } from "./helpers";

const INSTAGRAM_IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.1.0.25.100 (iPhone14,7; iOS 18_1; es_AR; es; scale=3.00; 1170x2532; 659212387)";
const INSTAGRAM_ANDROID =
  "Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.135 Mobile Safari/537.36 Instagram 360.0.0.52.192 Android (34/14; 450dpi; 1080x2340; samsung; SM-A546E; a54x; s5e8835; es_AR; 674117118)";

test.describe("P-10 Ingresar", () => {
  test("ofrece el código por email y enlaces a términos y privacidad", async ({ page }) => {
    await page.goto("/ingresar");
    await expect(
      page.getByRole("heading", { name: "Entrá para hablar con dueños o publicar" }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Entrar con un código por email" })).toBeVisible();
    await expect(
      page.getByRole("link", { name: "términos y condiciones", exact: true }),
    ).toHaveAttribute("href", "/terminos");
    await expect(page.getByRole("link", { name: "política de privacidad" })).toBeVisible();
    await expect(page.getByTestId("in-app-note")).toHaveCount(0);
  });

  for (const [name, userAgent] of [
    ["iPhone", INSTAGRAM_IPHONE],
    ["Android", INSTAGRAM_ANDROID],
  ] as const) {
    test.describe(`dentro de Instagram en ${name}`, () => {
      test.use({ userAgent });

      test("muestra primero el código y la nota para abrir en Chrome o Safari", async ({
        page,
      }) => {
        await page.goto("/ingresar");
        const code = page.getByRole("link", { name: "Entrar con un código por email" });
        await expect(code).toBeVisible();
        await expect(page.getByTestId("in-app-note")).toContainText("navegador de Instagram");
        // El código es la primera opción de la lista.
        const first = page
          .locator("section a, section button")
          .filter({ hasText: /código|Google/ })
          .first();
        await expect(first).toHaveText(/Entrar con un código por email/);
      });
    });
  }
});

test.describe("P-11 Código por email", () => {
  test.use({ userAgent: INSTAGRAM_IPHONE });

  test("entra con el código y vuelve a donde estaba", async ({ page }) => {
    const email = uniqueEmail("e2e-login");
    await page.goto("/ingresar/codigo?volver=%2Fno-existe");
    await requestCode(page, email);
    await expect(
      page.getByRole("heading", { name: "Ingresá el código de 6 números" }),
    ).toBeVisible();

    await enterLoginCode(page, email);

    await page.waitForURL("**/no-existe");
    await expect(page.getByRole("button", { name: `Tu cuenta: ${email}` })).toBeVisible();
  });

  test("un código incorrecto muestra el error y deja pedir otro", async ({ page }) => {
    const email = uniqueEmail("e2e-wrong");
    await page.goto("/ingresar/codigo");
    await requestCode(page, email);
    await readLoginCode(email);
    await page.getByLabel("Código de 6 números").fill("000000");
    await expect(page.getByText("El código no es correcto")).toBeVisible();
    await expect(page.getByRole("button", { name: /Pedir otro código/ })).toBeVisible();
  });

  test("si el servidor frena el ingreso por muchos intentos, dice cuánto esperar y deja el código escrito", async ({
    page,
  }) => {
    const email = uniqueEmail("e2e-login-limit");
    await page.goto("/ingresar/codigo?volver=%2Fno-existe");
    await requestCode(page, email);
    await expect(
      page.getByRole("heading", { name: "Ingresá el código de 6 números" }),
    ).toBeVisible();
    const code = await readLoginCode(email);

    // El tope real lo prueban las pruebas de integración. Acá se simula la respuesta del servidor
    // para ver qué le muestra la pantalla a quien queda frenado.
    const message =
      "Hubo muchos intentos de ingreso desde tu conexión. Probá de nuevo en 1 minuto.";
    await page.route("**/api/auth/sign-in/email-otp", (route) =>
      route.fulfill({
        status: 429,
        contentType: "application/json",
        body: JSON.stringify({ code: "RATE_LIMITED", message }),
      }),
    );
    const field = page.getByLabel("Código de 6 números");
    await field.fill(code);
    await expect(page.getByText(message)).toBeVisible();
    await expect(field).toHaveValue(code);

    // Pasada la espera, el mismo código entra.
    await page.unroute("**/api/auth/sign-in/email-otp");
    await page.getByRole("button", { name: "Confirmar y entrar" }).click();
    await page.waitForURL("**/no-existe");
    await expect(page.getByRole("button", { name: `Tu cuenta: ${email}` })).toBeVisible();
  });

  test("por encima del límite pide esperar y no manda más emails", async ({ page }) => {
    const email = uniqueEmail("e2e-limit");
    await page.goto("/ingresar/codigo");
    let blocked = false;
    for (let attempt = 0; attempt < 12 && !blocked; attempt++) {
      await requestCode(page, email);
      const limit = page.getByText(/Pediste muchos códigos\. Probá de nuevo en \d+/);
      const next = page.getByRole("heading", { name: "Ingresá el código de 6 números" });
      await expect(limit.or(next)).toBeVisible();
      if (await limit.isVisible()) {
        blocked = true;
      } else {
        await page.getByRole("button", { name: "Cambiar email" }).click();
      }
    }
    expect(blocked).toBe(true);
    const sent = await countEmailsTo(email);
    await requestCode(page, email);
    await expect(page.getByText(/Pediste muchos códigos/)).toBeVisible();
    expect(await countEmailsTo(email)).toBe(sent);
  });
});
