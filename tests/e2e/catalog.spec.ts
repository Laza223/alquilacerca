import { expect, test, type Page } from "@playwright/test";
import { expiredActiveCode, rentedRecentCode, visibleCodes } from "./catalog-db";

async function expectNoOverflow(page: Page, label: string) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, `${label} se desborda`).toBeLessThanOrEqual(0);
}

test("P-01 home: localidades con cantidad, destacados y recientes", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Alquilá sin inmobiliarias ni comisión en tu zona",
  );
  const localities = page.getByRole("navigation", { name: "Localidades" }).first();
  await expect(localities.getByRole("link", { name: /Luján/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Recién publicados" })).toBeVisible();
  await expect(page.locator("main article").first()).toBeVisible();
  await expectNoOverflow(page, "home");
});

test("criterio 8: tipo y barrio en el mismo lugar de la dirección", async ({ page }) => {
  await page.goto("/buenos-aires/lujan/departamentos");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Departamentos en alquiler en Luján",
  );
  const cards = page.getByRole("list", { name: "Avisos" }).locator("article");
  await expect(cards.first()).toBeVisible();
  for (const text of await cards.allInnerTexts()) expect(text).toMatch(/Departamento/);
  await expectNoOverflow(page, "listado por tipo");

  await page.goto("/buenos-aires/lujan/centro");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Alquileres en Centro, Luján");
  for (const text of await page
    .getByRole("list", { name: "Avisos" })
    .locator("article")
    .allInnerTexts()) {
    expect(text).toMatch(/Centro, Luján/);
  }
  await expectNoOverflow(page, "listado por barrio");

  expect((await page.goto("/buenos-aires/lujan/barrio-que-no-existe"))?.status()).toBe(404);
});

test("P-03 filtros: cuenta antes de aplicar y lleva a la dirección de la zona", async ({
  page,
}) => {
  await page.goto("/buenos-aires/lujan");
  await page.getByRole("button", { name: "Filtros" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("button", { name: "Acepta mascotas" }).click();
  const apply = sheet.getByRole("button", { name: /^Ver \d+ avisos?$/ });
  await expect(apply).toBeVisible();
  const count = Number((await apply.innerText()).replace(/\D/g, ""));
  await apply.click();
  await expect(page).toHaveURL(/\/buenos-aires\/lujan\?mascotas=1$/);
  await expect(
    page.getByText(`${count} aviso${count === 1 ? "" : "s"} con tus filtros`),
  ).toBeVisible();
  await expectNoOverflow(page, "filtros aplicados");
});

test("P-04 ficha: datos, mapa que se carga al llegar y barra fija", async ({ page }) => {
  const [code] = await visibleCodes("lujan");
  await page.goto(`/propiedad/${code}`);
  await expect(page).toHaveURL(new RegExp(`/propiedad/[a-z0-9-]+-${code}$`));
  await expect(page.getByText(`Código del aviso: ${code}`)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Condiciones" })).toBeVisible();
  await expect(page.getByText("No quiere ser contactado por inmobiliarias.")).toBeVisible();
  await expect(page.getByText("Cuidate de las estafas")).toBeVisible();
  await expect(page.getByRole("button", { name: "Contactar por WhatsApp" }).first()).toBeVisible();

  const map = page.getByTestId("zone-map");
  await expect(map).toHaveAttribute("data-map-loaded", "false");
  await map.scrollIntoViewIfNeeded();
  await expect(map).toHaveAttribute("data-map-loaded", "true");

  const structured = await page.locator('script[type="application/ld+json"]').allTextContents();
  expect(structured.join("")).toContain('"RealEstateListing"');
  await expectNoOverflow(page, "ficha");
});

test("criterio 7 (P-06): una ficha vencida responde que no existe y muestra avisos de la zona", async ({
  page,
}) => {
  const code = await expiredActiveCode();
  const response = await page.goto(`/propiedad/${code}`);
  expect(response?.status()).toBe(404);
  await expect(
    page.getByRole("heading", { name: "Este aviso ya no está disponible" }),
  ).toBeVisible();
  await expect(page.locator("main article").first()).toBeVisible();
  // Next.js suma su propio noindex en los 404; todas las etiquetas tienen que decir noindex.
  const robots = await page
    .locator('meta[name="robots"]')
    .evaluateAll((tags) => tags.map((t) => t.getAttribute("content")));
  expect(robots.length).toBeGreaterThan(0);
  for (const content of robots) expect(content).toMatch(/noindex/);
  await expectNoOverflow(page, "ficha vencida");
});

test("ficha alquilada: cartel y sin botón de contacto", async ({ page }) => {
  const response = await page.goto(`/propiedad/${await rentedRecentCode()}`);
  expect(response?.status()).toBe(200);
  await expect(page.getByText("Alquilado").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Contactar por WhatsApp" })).toHaveCount(0);
});

test("P-05 buscador libre y búsqueda por código", async ({ page }) => {
  await page.goto("/buscar?tipo=casas");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Casas en alquiler");
  await expectNoOverflow(page, "buscador");

  const [code] = await visibleCodes("pilar");
  await page.getByLabel("¿Tenés el código de un aviso?").fill(String(code));
  await page.getByRole("button", { name: "Ir al aviso" }).click();
  await expect(page).toHaveURL(new RegExp(`/propiedad/.+-${code}$`));

  await page.goto("/buscar?codigo=7");
  await expect(page.getByText("No encontramos un aviso con el código")).toBeVisible();
});

test("P-07 localidad todavía no disponible", async ({ page }) => {
  await page.goto("/buenos-aires/general-las-heras");
  await expect(
    page.getByRole("heading", { name: "Todavía no llegamos a General Las Heras" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Avisame cuando lleguen" })).toBeVisible();
  await expectNoOverflow(page, "localidad inactiva");
});

test("buscador de zonas: tolera errores de tipeo", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Buscá tu localidad o barrio" }).fill("jauregi");
  await page
    .getByRole("option", { name: /Jáuregui/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/buenos-aires\/jauregui$/);
});

test("mapa del sitio separado y robots", async ({ request }) => {
  const zones = await request.get("/sitemap/zonas.xml");
  expect(zones.status()).toBe(200);
  expect(await zones.text()).toContain("<urlset");
  const listings = await request.get("/sitemap/fichas.xml");
  expect(listings.status()).toBe(200);
  expect(await listings.text()).toContain("/propiedad/");
});
