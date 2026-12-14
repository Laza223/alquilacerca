import { expect, test, type Page } from "@playwright/test";
import { query } from "./catalog-db";
import { readEmail, uniqueEmail } from "./helpers";
import {
  choosePhotos,
  expectNoHorizontalScroll,
  fillConditions,
  fillFeatures,
  fillLocation,
  fillOwner,
  fillTitle,
  login,
  startDraft,
  waitForReadyPhotos,
} from "./publish-helpers";

/**
 * M3 · Pagos, a 360 píxeles, con Mercado Pago simulado (sin credenciales). El checkout simulado
 * manda el aviso de pago firmado a la ruta real, así que el recorrido es el mismo que con Mercado
 * Pago: la página de resultado solo muestra lo que ya aplicó el aviso de pago.
 *
 * Usa los precios de prueba de `pnpm db:seed:demo` (los carga el globalSetup) en Luján. Mercedes no
 * tiene precio propio: la prueba de "sin precios" le saca por un momento el precio por defecto.
 */
test.setTimeout(150_000);

/** Del inicio del quiz a P-30, con un dueño nuevo. */
async function draftToPlan(page: Page, locality: string) {
  await startDraft(page);
  await fillLocation(page, locality);
  await fillFeatures(page);
  await fillConditions(page);
  await choosePhotos(page, 1);
  await waitForReadyPhotos(page, 1);
  await page.getByRole("button", { name: "Continuar al título" }).click();
  await fillTitle(page, undefined, locality);
  await login(page, uniqueEmail("e2e-pagar"));
  await fillOwner(page);
  await page.getByRole("button", { name: "Confirmar y seguir" }).click();
  await page.waitForURL("**/publicar/plan");
}

async function listingCodeOnPage(page: Page) {
  const text = await page.getByText(/Número de propiedad: \d+/).textContent();
  return /(\d+)/.exec(text ?? "")![1]!;
}

test.describe("Pagar y publicar", () => {
  test("con regalo de estreno: publica gratis y sale al aire al instante", async ({ page }) => {
    await draftToPlan(page, "Luján");
    const code = await listingCodeOnPage(page);

    await expect(page.getByTestId("gift-offer")).toContainText("Gratis");
    await expect(page.getByRole("radio")).toHaveCount(0);
    await expect(page.getByTestId("founder-left")).toHaveText(/Queda(n)? \d+ lugar(es)?\./);
    const publish = page.getByRole("button", { name: "Publicar gratis" });
    await expect(publish).toBeDisabled();
    await expectNoHorizontalScroll(page);
    await page.getByRole("checkbox").check();
    await publish.click();

    await page.waitForURL("**/mi-cuenta/avisos/*?regalo=1");
    await expect(page.getByTestId("gift-published")).toBeVisible();
    await expectNoHorizontalScroll(page);
    const [row] = await query<{ status: string; orders: number }>(
      `select l.status, (select count(*)::int from orders o where o.listing_id = l.id) as orders
       from listings l where l.code = $1`,
      [code],
    );
    expect(row).toMatchObject({ status: "active", orders: 0 });
  });

  test("sin regalo: tarjeta rechazada, después aprobada, y la publicación sale publicada", async ({
    page,
  }) => {
    const [quota] = await query<{ founder_quota_limit: number }>(
      "select founder_quota_limit from localities where slug = 'lujan'",
    );
    await query("update localities set founder_quota_limit = 0 where slug = 'lujan'");
    try {
      await payAndPublish(page);
    } finally {
      await query("update localities set founder_quota_limit = $1 where slug = 'lujan'", [
        quota!.founder_quota_limit,
      ]);
    }
  });

  test("una localidad sin precios no deja pagar y lo explica", async ({ page }) => {
    await draftToPlan(page, "Mercedes");
    // Sin precio propio ni precio por defecto, Mercedes queda sin precios. Se restaura al final.
    const defaults = await query<{ plan_id: string; list_price: number; founder_price: number }>(
      "delete from plan_prices where locality_id is null returning plan_id, list_price, founder_price",
    );
    try {
      await page.reload();
      await expectNoPrices(page);
    } finally {
      for (const row of defaults) {
        await query(
          `insert into plan_prices (plan_id, locality_id, list_price, founder_price)
           values ($1, null, $2, $3) on conflict do nothing`,
          [row.plan_id, row.list_price, row.founder_price],
        );
      }
    }
  });
});

async function payAndPublish(page: Page) {
  await draftToPlan(page, "Luján");
  const code = await listingCodeOnPage(page);

  // P-30: tres planes y el botón trabado hasta tildar la declaración.
  await expect(
    page.getByRole("heading", { name: "Tu publicación está lista para publicarse" }),
  ).toBeVisible();
  await expect(page.getByRole("radio")).toHaveCount(3);
  const pay = page.getByRole("button", { name: "Pagar con Mercado Pago" });
  await expect(pay).toBeDisabled();
  await expect(page.getByText("Tildá la declaración jurada para pagar.")).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.getByRole("checkbox").check();
  await expect(pay).toBeEnabled();
  await pay.click();

  // Checkout simulado: el monto es el de lista del plan "Más elegido" (precio de prueba).
  await page.waitForURL("**/dev/mercadopago/checkout?order=*");
  await expect(page.getByTestId("fake-amount")).toContainText("22.222");
  await page.getByRole("button", { name: "Pagar (tarjeta rechazada)" }).click();

  await page.waitForURL("**/pago/resultado?**");
  await expect(page.getByTestId("payment-rejected")).toBeVisible();
  await expectNoHorizontalScroll(page);
  const [pending] = await query<{ status: string }>(
    "select l.status from listings l where l.code = $1",
    [code],
  );
  expect(pending!.status).toBe("pending_payment");

  // Reintentar con el mismo link y pagar con tarjeta aprobada.
  await page.getByRole("link", { name: "Volver a intentar" }).click();
  await page.waitForURL("**/dev/mercadopago/checkout?order=*");
  await page.getByRole("button", { name: "Pagar (tarjeta aprobada)" }).click();

  await page.waitForURL("**/pago/resultado?**");
  await expect(page.getByTestId("payment-paid")).toBeVisible({ timeout: 15_000 });
  await expectNoHorizontalScroll(page);

  // La orden quedó paga a precio de lista, con la declaración guardada y su versión.
  const [order] = await query<{
    status: string;
    amount: number;
    is_founder: boolean;
    text_version: string;
  }>(
    `select o.status, o.amount, o.is_founder, d.text_version
       from orders o join listings l on l.id = o.listing_id
       join declarations d on d.id = o.declaration_id
       where l.code = $1 and o.status = 'paid'`,
    [code],
  );
  expect(order).toMatchObject({ status: "paid", amount: 22_222, is_founder: false });
  expect(order!.text_version).toMatch(/^\d{4}-\d{2}-\d{2}$/);

  // La ficha está publicada y aparece en el listado de su localidad.
  const listingHref = await page
    .getByRole("link", { name: "Ver mi publicación" })
    .getAttribute("href");
  expect(listingHref).toBeTruthy();
  await page.getByRole("link", { name: "Ver mi publicación" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Depto 2 ambientes");
  await expect
    .poll(
      async () => {
        await page.goto("/buenos-aires/lujan");
        return page.locator(`a[href="${listingHref}"]`).count();
      },
      { timeout: 60_000, intervals: [2_000, 5_000] },
    )
    .toBeGreaterThan(0);
}

async function expectNoPrices(page: Page) {
  await expect(page.getByTestId("no-prices")).toBeVisible();
  await expect(page.getByText("Todavía no se puede publicar en Mercedes")).toBeVisible();
  await expect(page.getByText("No se cobró nada.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Pagar con Mercado Pago" })).toHaveCount(0);
  await expectNoHorizontalScroll(page);
}

test.describe("Arrepentimiento", () => {
  test("funciona sin sesión, muestra el código y lo manda por email", async ({ page }) => {
    const email = uniqueEmail("e2e-arrepentimiento");
    await page.goto("/arrepentimiento");
    await expectNoHorizontalScroll(page);
    await page.getByLabel("Nombre y apellido").fill("Ana Prueba");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel(/Número de propiedad o dato del pago/).fill("123456");
    await expect(page.locator('input[name="cf-turnstile-response"]')).toHaveValue(/.+/, {
      timeout: 20_000,
    });
    await page.getByRole("button", { name: "Enviar pedido" }).click();

    const shown = page.getByTestId("withdrawal-code");
    await expect(shown).toHaveText(/ARR-[2-9A-Z]{6}/);
    const requestCodeText = /ARR-[2-9A-Z]{6}/.exec((await shown.textContent()) ?? "")![0];
    const received = await readEmail(email, /Recibimos tu pedido de arrepentimiento/);
    expect(received.subject).toContain(requestCodeText);
  });
});
