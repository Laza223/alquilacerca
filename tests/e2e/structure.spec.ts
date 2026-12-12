import { expect, test } from "@playwright/test";

test("la home muestra la marca, la barra y el pie", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Alquileres dueño directo en tu zona",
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
  // El pie no manda a /buscar, que no se indexa (docs/designs/seo.md, "Enlaces internos").
  await expect(footer.locator('a[href^="/buscar"]')).toHaveCount(0);
});

test("nada se desborda a 360 píxeles", async ({ page }) => {
  for (const path of ["/", "/ingresar", "/ingresar/codigo", "/no-existe"]) {
    await page.goto(path);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, path).toBeLessThanOrEqual(0);

    // La barra tiene que entrar con su margen: las letras se dibujan distinto en cada
    // sistema, así que llegar justo al borde en una máquina es desbordarse en otra.
    const headerSlack = await page.evaluate(() => {
      const bar = document.querySelector("header > div");
      if (!bar) return null;
      const style = getComputedStyle(bar);
      const available =
        bar.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const children = [...bar.children];
      const used = children.reduce((sum, child) => sum + child.getBoundingClientRect().width, 0);
      const gaps = parseFloat(style.columnGap) * (children.length - 1);
      return available - used - gaps;
    });
    expect(headerSlack, `${path}: la barra no entra en su margen`).toBeGreaterThanOrEqual(4);
  }
});

test("una dirección que no existe muestra la pantalla de no encontrada", async ({ page }) => {
  const response = await page.goto("/esta-pagina-no-existe");
  expect(response?.status()).toBe(404);
  await expect(
    page.getByRole("heading", {
      name: "Esta página no existe o la propiedad ya no está publicada",
    }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Volver a los alquileres" })).toBeVisible();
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
