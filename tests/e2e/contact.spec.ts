/**
 * Contacto por WhatsApp y reporte desde la ficha, a 360 píxeles (M4, criterios 1, 2, 7 y 12).
 * Sin sesión, el botón abre la hoja de ingreso; con el código por email la acción sigue sola,
 * en la misma ficha, y entrega el enlace de WhatsApp con el número del dueño.
 */
import { expect, test, type Page } from "@playwright/test";
import { query, visibleCodes } from "./catalog-db";
import { signInFromSheet, uniqueEmail, waitForSheetTurnstile } from "./helpers";

const INSTAGRAM_IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.1.0.25.100 (iPhone14,7; iOS 18_1; es_AR; es; scale=3.00; 1170x2532; 659212387)";

async function ownerPhone(code: number): Promise<string> {
  const [row] = await query<{ phone: string }>(
    `select p.whatsapp_e164 as phone from listings l
     join user_profiles p on p.user_id = l.owner_id where l.code = $1`,
    [code],
  );
  return row!.phone;
}

async function leadCount(code: number, email: string): Promise<number> {
  const [row] = await query<{ count: string }>(
    `select count(*) from leads ld join listings l on l.id = ld.listing_id
     join "user" u on u.id = ld.user_id where l.code = $1 and u.email = $2`,
    [code, email],
  );
  return Number(row!.count);
}

async function contactWithoutSession(page: Page, code: number, email: string) {
  await page.goto(`/propiedad/${code}`);
  const path = new URL(page.url()).pathname;
  // A 360 píxeles hay dos botones (el de la ficha y la barra fija): los dos abren lo mismo.
  await page.getByRole("button", { name: "Contactar por WhatsApp" }).last().click();
  await expect(page.getByRole("dialog")).toContainText("Ingresá para ver el WhatsApp del dueño");
  await signInFromSheet(page, email);

  const link = page.getByTestId("open-whatsapp");
  await expect(link).toBeVisible({ timeout: 20_000 });
  const href = (await link.getAttribute("href")) ?? "";
  const phone = await ownerPhone(code);
  expect(href.startsWith(`https://wa.me/${phone.replace("+", "")}?text=`)).toBe(true);
  const message = decodeURIComponent(href.split("?text=")[1] ?? "");
  expect(message).toContain(`número ${code}`);
  expect(message).toContain("AlquilaCerca");
  expect(message).toContain(path);
  // El enlace es real (anda en los navegadores internos) y no se movió de la ficha.
  await expect(link).toHaveAttribute("target", "_blank");
  expect(new URL(page.url()).pathname).toBe(path);
  await expect(page.getByRole("dialog")).toContainText("Cuidate de las estafas");
  expect(await leadCount(code, email)).toBe(1);
}

test.describe("P-60 Contacto", () => {
  test("sin sesión pide ingresar y después entrega el WhatsApp en la misma ficha", async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const [code] = await visibleCodes("lujan");
    await contactWithoutSession(page, code!, uniqueEmail("e2e-contacto"));
  });

  test.describe("dentro de Instagram", () => {
    test.use({ userAgent: INSTAGRAM_IPHONE });

    test("ofrece el código primero y el contacto funciona igual", async ({ page }) => {
      test.setTimeout(90_000);
      const codes = await visibleCodes("lujan");
      const code = codes[1]!;
      await page.goto(`/propiedad/${code}`);
      await page.getByRole("button", { name: "Contactar por WhatsApp" }).last().click();
      // El primer control de la hoja es el email (Google, si está configurado, va después).
      const first = page
        .getByRole("dialog")
        .locator("input, button")
        .filter({ visible: true })
        .first();
      await expect(first).toHaveAttribute("type", "email");
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await contactWithoutSession(page, code, uniqueEmail("e2e-contacto-ig"));
    });
  });

  test("la respuesta del contacto sin sesión no trae el teléfono", async ({ request }) => {
    const [code] = await visibleCodes("lujan");
    const response = await request.post("/api/contact", {
      data: { code, turnstileToken: "XXXX.DUMMY.TOKEN.XXXX" },
    });
    expect(response.status()).toBe(401);
    const phone = await ownerPhone(code!);
    expect(await response.text()).not.toContain(phone.slice(-10));
  });
});

test.describe("P-61 Reporte", () => {
  test("se reporta una vez y el segundo intento avisa que ya se reportó", async ({ page }) => {
    test.setTimeout(90_000);
    const codes = await visibleCodes("lujan");
    const code = codes[2]!;
    const email = uniqueEmail("e2e-reporte");
    await page.goto(`/propiedad/${code}`);
    await page.getByTestId("report-button").click();
    await expect(page.getByRole("dialog")).toContainText("Ingresá para reportar");
    await signInFromSheet(page, email);

    const sheet = page.getByRole("dialog");
    // `exact`: el título de la hoja de ingreso ("Ingresá para reportar esta propiedad") lo contiene.
    await expect(
      sheet.getByRole("heading", { name: "Reportar esta propiedad", exact: true }),
    ).toBeVisible({ timeout: 20_000 });
    await sheet.getByRole("radio", { name: "Me quieren cobrar comisión" }).click();
    await waitForSheetTurnstile(page);
    await sheet.getByRole("button", { name: "Enviar reporte" }).click();
    await expect(sheet).toContainText("Gracias por avisarnos");
    await sheet.getByRole("button", { name: "Listo" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await page.getByTestId("report-button").click();
    await page.getByRole("dialog").getByRole("radio", { name: "Parece una estafa" }).click();
    await waitForSheetTurnstile(page);
    await page.getByRole("dialog").getByRole("button", { name: "Enviar reporte" }).click();
    await expect(page.getByRole("dialog")).toContainText("Ya reportaste esta propiedad");

    const [row] = await query<{ count: string }>(
      `select count(*) from reports r join listings l on l.id = r.listing_id
       join "user" u on u.id = r.reporter_id where l.code = $1 and u.email = $2`,
      [code, email],
    );
    expect(Number(row!.count)).toBe(1);
  });
});
