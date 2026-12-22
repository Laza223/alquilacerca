import { expect, test, type Page } from "@playwright/test";
import { query } from "./catalog-db";
import { uniqueEmail } from "./helpers";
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
 * M5 · Panel del dueño, a 360 píxeles, con Mercado Pago simulado. Publica un aviso pagando y
 * después recorre Mis avisos, pausar y reanudar, editar, renovar y destacar
 * pagando, y "Ya lo alquilé". Usa los precios de prueba de `pnpm db:seed:demo`.
 */
test.setTimeout(420_000);

type ListingRow = {
  id: string;
  status: string;
  expires_at: Date;
  featured_until: Date | null;
  price_amount: string;
  review_origin: string | null;
};

async function listingByCode(code: string): Promise<ListingRow> {
  const [row] = await query<ListingRow>(
    `select id, status, expires_at, featured_until, price_amount, review_origin
     from listings where code = $1`,
    [code],
  );
  return row!;
}

/** Publica con el regalo de estreno: entra directo, sin pasar por Mercado Pago. */
async function publishGift(page: Page): Promise<string> {
  await startDraft(page);
  await fillLocation(page, "Luján");
  await fillFeatures(page);
  await fillConditions(page);
  await choosePhotos(page, 1);
  await waitForReadyPhotos(page, 1);
  await page.getByRole("button", { name: "Continuar al título" }).click();
  await fillTitle(page, undefined, "Luján");
  await login(page, uniqueEmail("e2e-panel"));
  await fillOwner(page);
  await page.getByRole("button", { name: "Confirmar y seguir" }).click();
  await page.waitForURL("**/publicar/plan");
  const text = await page.getByText(/Número de propiedad: \d+/).textContent();
  const code = /(\d+)/.exec(text ?? "")![1]!;
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Publicar gratis" }).click();
  await page.waitForURL("**/mi-cuenta/avisos/*?regalo=1");
  await expect(page.getByTestId("gift-published")).toBeVisible();
  await expectNoHorizontalScroll(page);
  return code;
}

async function payApproved(page: Page) {
  await page.waitForURL("**/dev/mercadopago/checkout?order=*");
  await page.getByRole("button", { name: "Pagar (tarjeta aprobada)" }).click();
  await page.waitForURL("**/pago/resultado?**");
  await expect(page.getByTestId("payment-paid")).toBeVisible({ timeout: 15_000 });
}

const status = (page: Page) => page.getByTestId("owner-status");

// La prueba de login que agota el límite de códigos puede correr justo antes: sin esto, el login
// de esta prueba queda frenado hasta que pase la ventana.
test.beforeAll(async () => {
  await query("delete from rate_limits");
});

test("el dueño administra su aviso desde el panel", async ({ page }) => {
  const code = await publishGift(page);
  const published = await listingByCode(code);
  const detailPath = `/mi-cuenta/avisos/${published.id}`;

  // P-50: la tarjeta con estado, días, visitas y "Ya lo alquilé" a la vista.
  await page.goto("/mi-cuenta");
  await page.getByRole("link", { name: /Mis publicaciones/ }).click();
  await page.waitForURL("**/mi-cuenta/avisos");
  const card = page.locator(`[data-testid="owner-listing"][data-code="${code}"]`);
  await expect(card.getByTestId("owner-status")).toHaveText("Publicado");
  await expect(card.getByText(/Quedan \d+ días/)).toBeVisible();
  await expect(card.getByText("0 visitas")).toBeVisible();
  await expect(card.getByTestId("mark-rented")).toBeVisible();
  await expectNoHorizontalScroll(page);

  // P-51: pausar no toca el vencimiento; reanudar lo vuelve a publicar.
  await card.getByRole("link").first().click();
  await page.waitForURL(`**${detailPath}`);
  await expect(page.getByTestId("owner-expires")).toContainText("Publicado hasta el");
  await expectNoHorizontalScroll(page);
  await page.getByRole("button", { name: "Pausar" }).click();
  await expect(status(page)).toHaveText("Pausado");
  const paused = await listingByCode(code);
  expect(paused.status).toBe("paused");
  expect(paused.expires_at.getTime()).toBe(published.expires_at.getTime());
  await page.getByRole("button", { name: "Reanudar" }).click();
  await expect(status(page)).toHaveText("Publicado");

  // Editar el precio: se guarda al momento, sin revisión, y la ficha lo muestra (criterio 5).
  await page.getByRole("link", { name: "Editar" }).click();
  await page.waitForURL(`**${detailPath}/editar`);
  await expectNoHorizontalScroll(page);
  await page.getByRole("link", { name: /Precio y condiciones/ }).click();
  await page.waitForURL(`**${detailPath}/editar/condiciones`);
  const price = page.getByLabel("Precio por mes", { exact: true });
  await expect(price).toHaveValue("450.000", { timeout: 20_000 });
  await price.click();
  await price.press("ControlOrMeta+a");
  await price.press("Backspace");
  await price.pressSequentially("520000");
  await expect(price).toHaveValue("520.000");
  await expectNoHorizontalScroll(page);
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await page.waitForURL(`**${detailPath}/editar?guardado=1`);
  await expect(page.getByText("Guardamos el cambio.")).toBeVisible();
  const repriced = await listingByCode(code);
  expect(Number(repriced.price_amount)).toBe(520_000);
  expect(repriced.status).toBe("active");
  await page.goto(detailPath);
  const fichaHref = await page.getByRole("link", { name: "Ver ficha" }).getAttribute("href");
  await page.goto(fichaHref!);
  await expect(page.getByText("520.000").first()).toBeVisible();

  // P-64: posteo e historia para Instagram, con el precio nuevo y el texto sugerido (D-160).
  await page.goto(detailPath);
  await page.getByTestId("social-share-open").click();
  const sheet = page.getByTestId("social-share-sheet");
  await expect(sheet).toBeVisible();
  await expect(sheet.getByTestId("social-share-caption")).toContainText(`(código ${code})`);
  await expect(sheet.getByTestId("social-share-caption")).toContainText("$520.000");
  for (const [label, slug, height] of [
    ["Posteo", "posteo", 1350],
    ["Historia", "historia", 1920],
  ] as const) {
    await sheet.getByRole("button", { name: label, exact: true }).click();
    const preview = sheet.getByTestId("social-share-preview");
    await expect(preview).toHaveAttribute("src", new RegExp(`/og/propiedad/${code}/${slug}\\?v=`));
    await expect
      .poll(() => preview.evaluate((img: HTMLImageElement) => img.naturalHeight), {
        timeout: 30_000,
      })
      .toBe(height);
    await expect(sheet.getByTestId("social-share-download")).toHaveAttribute(
      "download",
      `alquilacerca-${code}-${slug}.jpg`,
    );
  }
  await expectNoHorizontalScroll(page);
  await page.keyboard.press("Escape");

  // P-52: renovar suma los días del plan al vencimiento actual (criterio 7).
  await page.goto(detailPath);
  await page.getByRole("link", { name: "Renovar" }).click();
  await page.waitForURL(`**${detailPath}/renovar`);
  await expect(page.getByRole("radio")).toHaveCount(3);
  await expect(page.getByTestId("renewal-date").first()).toContainText("Queda publicado hasta el");
  await expectNoHorizontalScroll(page);
  // La barra de pago no tapa el pie: el botón de arrepentimiento se puede tocar.
  const withdrawal = page
    .getByRole("contentinfo")
    .getByRole("link", { name: "Botón de arrepentimiento" });
  await withdrawal.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const box = (await withdrawal.boundingBox())!;
  const onTop = await page.evaluate(
    ([x, y]) => document.elementFromPoint(x!, y!)?.closest("a")?.textContent ?? "",
    [box.x + box.width / 2, box.y + box.height / 2],
  );
  expect(onTop).toContain("arrepentimiento");
  await page.getByRole("button", { name: "Pagar con Mercado Pago" }).click();
  await payApproved(page);
  await expect(page.getByTestId("payment-paid")).toHaveAttribute("data-kind", "renewal");
  const [renewal] = await query<{ days: number }>(
    `select o.days from orders o join listings l on l.id = o.listing_id
     where l.code = $1 and o.kind = 'renewal' and o.status = 'paid'`,
    [code],
  );
  const renewed = await listingByCode(code);
  expect(renewed.expires_at.getTime() - published.expires_at.getTime()).toBe(
    renewal!.days * 24 * 60 * 60 * 1000,
  );

  // P-53: con 7 días de vigencia solo se ofrece el paquete que entra (criterio 8).
  // Sin destacado (el plan "Más elegido" trae días de destacado, D-95) y con 7 días de vigencia.
  await query(
    `update listings set expires_at = now() + interval '7 days', featured_until = null
     where code = $1`,
    [code],
  );
  await page.goto(`${detailPath}/destacar`);
  await expect(page.getByTestId("pack-5")).toBeVisible();
  await expect(page.getByTestId("pack-10")).toHaveCount(0);
  await expect(page.getByTestId("pack-15")).toHaveCount(0);
  await expectNoHorizontalScroll(page);
  await page.getByRole("button", { name: "Pagar con Mercado Pago" }).click();
  await payApproved(page);
  await expect(page.getByTestId("payment-paid")).toHaveAttribute("data-kind", "featured");
  const featured = await listingByCode(code);
  expect(featured.featured_until!.getTime()).toBeGreaterThan(Date.now());
  await page.goto(detailPath);
  await expect(page.getByTestId("owner-featured")).toContainText("Destacado hasta el");

  // P-54: "Ya lo alquilé" con confirmación y agradecimiento; después se vuelve a publicar.
  await page.getByTestId("mark-rented").click();
  await expect(page.getByRole("heading", { name: "¿Ya lo alquilaste?" })).toBeVisible();
  await page.getByTestId("confirm-rented").click();
  await expect(page.getByRole("heading", { name: "¡Felicitaciones!" })).toBeVisible();
  await page.getByRole("button", { name: "Listo" }).click();
  await expect(status(page)).toHaveText("Alquilado");
  expect((await listingByCode(code)).status).toBe("rented");
  await page.getByRole("button", { name: "Volver a publicar" }).click();
  await expect(status(page)).toHaveText("Publicado");

  // Cambiar la localidad se guarda, sigue publicado y queda para revisar (criterio 6).
  await page.goto(`${detailPath}/editar/ubicacion`);
  await expect(page.getByLabel("Localidad", { exact: true })).toBeVisible({ timeout: 20_000 });
  await page.getByLabel("Localidad", { exact: true }).selectOption({ label: "Mercedes" });
  await expect(page.getByTestId("location-map-canvas")).toHaveAttribute("data-ready", "true", {
    timeout: 20_000,
  });
  await page.getByTestId("location-map").locator("canvas").focus();
  await page.keyboard.press("ArrowRight");
  // El teclado mueve el mapa con una animación: el punto recién se guarda cuando termina.
  await expect(page.getByTestId("location-map-canvas")).toHaveAttribute("data-moved", "true");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await page.waitForURL(`**${detailPath}/editar?guardado=1`);
  const moved = await listingByCode(code);
  expect(moved).toMatchObject({ status: "active", review_origin: "edit" });
  await page.goto(detailPath);
  await expect(status(page)).toHaveText("Publicado");

  // El aviso de otra cuenta no existe para este dueño (criterio 1).
  const [other] = await query<{ id: string }>(
    `select id from listings
     where owner_id is distinct from (select owner_id from listings where code = $1)
       and deleted_at is null
     limit 1`,
    [code],
  );
  const response = await page.goto(`/mi-cuenta/avisos/${other!.id}`);
  expect(response?.status()).toBe(404);
});
