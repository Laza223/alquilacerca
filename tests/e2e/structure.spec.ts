import { expect, test } from "@playwright/test";

test("la home muestra la marca, la barra y el pie", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Alquileres de dueño directo, sin comisión",
  );
  const header = page.getByRole("banner");
  await expect(header.getByRole("link", { name: /AlquilaCerca/ })).toBeVisible();
  await expect(header.getByRole("link", { name: "Publicar" })).toBeVisible();
  await expect(header.getByRole("link", { name: "Ingresar" })).toBeVisible();

  const footer = page.getByRole("contentinfo");
  for (const name of ["Luján", "Jáuregui", "Open Door", "Pilar", "Ayuda", "Privacidad"]) {
    await expect(footer.getByRole("link", { name, exact: true })).toBeVisible();
  }
  await expect(footer.getByRole("link", { name: "Botón de arrepentimiento" })).toBeVisible();
});

test("nada se desborda a 360 píxeles", async ({ page }) => {
  for (const path of ["/", "/ingresar", "/ingresar/codigo", "/no-existe"]) {
    await page.goto(path);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});

test("una dirección que no existe muestra la pantalla de no encontrada", async ({ page }) => {
  const response = await page.goto("/esta-pagina-no-existe");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "No encontramos esta página" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Ir al inicio" })).toBeVisible();
});

test("el sitio no se indexa antes del lanzamiento y tiene sus íconos", async ({
  page,
  request,
}) => {
  const robots = await request.get("/robots.txt");
  expect(await robots.text()).toContain("Disallow: /");
  await page.goto("/");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  expect((await request.get("/icon.svg")).ok()).toBe(true);
  expect((await request.get("/favicon.ico")).ok()).toBe(true);
  expect((await request.get("/apple-icon.png")).ok()).toBe(true);
  expect((await request.get("/manifest.webmanifest")).ok()).toBe(true);
  expect((await request.get("/opengraph-image.png")).ok()).toBe(true);
});
