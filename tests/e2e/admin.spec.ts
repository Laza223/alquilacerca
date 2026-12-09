/**
 * Panel de admin a 360 píxeles (M6, criterio 1 y flujos de P-70 a P-79).
 * - Una cuenta común recibe 404 en cada pantalla de `/admin` y en la exportación.
 * - Admin aprueba y rechaza casos de la cola, ve un DNI a pedido y exporta órdenes.
 * Cada prueba ingresa una sola vez (en CI hay un límite de códigos por email).
 */
import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { query } from "./catalog-db";
import { countEmailsTo, enterLoginCode, requestCode, uniqueEmail } from "./helpers";
import { expectNoHorizontalScroll } from "./publish-helpers";

const ADMIN_EMAIL = "admin@alquilacerca.test";
const SAMPLE_UUID = "00000000-0000-4000-8000-000000000000";

async function signIn(page: Page, email: string, back: string) {
  await page.goto(`/ingresar/codigo?volver=${encodeURIComponent(back)}`);
  // El email del admin es fijo: en `.tmp/emails` quedan sus códigos de corridas anteriores.
  // Hay que esperar el email nuevo antes de leer el código, o se lee uno viejo.
  const before = await countEmailsTo(email);
  await requestCode(page, email);
  await expect.poll(() => countEmailsTo(email), { timeout: 15_000 }).toBeGreaterThan(before);
  await enterLoginCode(page, email);
  await page.waitForURL(`**${back}`);
}

/** Todas las direcciones de `/admin`, leídas de los `page.tsx` (con valores de ejemplo). */
function adminPaths(dir = "src/app/admin"): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return name.startsWith("_") ? [] : adminPaths(full);
    if (name !== "page.tsx") return [];
    const route = path
      .relative("src/app", dir)
      .split(path.sep)
      .map((segment) =>
        segment === "[code]" ? "1001" : /^\[.+\]$/.test(segment) ? SAMPLE_UUID : segment,
      )
      .join("/");
    return [`/${route}`];
  });
}

test("una cuenta común no entra a ninguna pantalla de admin", async ({ page }) => {
  test.setTimeout(180_000);
  const paths = adminPaths();
  expect(paths).toContain("/admin");
  expect(paths.length).toBeGreaterThanOrEqual(15);

  await signIn(page, uniqueEmail("e2e-comun"), "/mi-cuenta");
  await expect(page.getByRole("link", { name: "Administración" })).toHaveCount(0);
  for (const target of paths) {
    const response = await page.goto(target);
    expect(response?.status(), target).toBe(404);
    await expect(page.getByRole("navigation", { name: "Administración" })).toHaveCount(0);
  }
  const exported = await page.request.post("/admin/ordenes/exportar/csv", {
    form: { desde: "2026-01-01", hasta: "2026-12-31" },
  });
  expect(exported.status()).toBe(404);
});

test("admin aprueba y rechaza casos, ve un DNI y exporta órdenes", async ({ page }) => {
  test.setTimeout(300_000);
  await signIn(page, ADMIN_EMAIL, "/mi-cuenta");
  await page.getByRole("link", { name: "Administración" }).click();
  await page.waitForURL("**/admin");
  await expect(page.getByRole("heading", { name: "Tablero" })).toBeVisible();
  await expectNoHorizontalScroll(page);

  // Cola (P-71): el caso antes de pagar está demorado.
  await page.goto("/admin/revision");
  const prePayment = page.getByRole("link", { name: /trato con inmobiliaria/ });
  await expect(prePayment).toContainText("Demorado");
  await expectNoHorizontalScroll(page);

  // Rechazarlo (P-72).
  await prePayment.click();
  await page.getByRole("button", { name: "Rechazar" }).click();
  const reject = page.getByRole("alertdialog");
  await reject.getByLabel("Motivo").selectOption("broker");
  await reject.getByLabel(/Mensaje para el dueño/).fill("Vimos que es una inmobiliaria.");
  await reject.getByRole("button", { name: "Rechazar" }).click();
  await expect(page.getByText("Este caso ya no está en la cola.")).toBeVisible();

  // Aprobar el caso por reportes: vuelve a publicarse.
  await page.goto("/admin/revision");
  await page.getByRole("link", { name: /Casa con patio/ }).click();
  await expect(page.getByText("Me pidió una seña")).toBeVisible();
  await page.getByRole("button", { name: "Aprobar" }).click();
  const approve = page.getByRole("alertdialog");
  await approve.getByRole("radio", { name: /se descartan/ }).check();
  await approve.getByRole("button", { name: "Aprobar" }).click();
  await expect(page.getByText("Este caso ya no está en la cola.")).toBeVisible();
  const [reported] = await query<{ status: string }>(
    `select status from listings where title = 'Casa con patio cerca de la estación' and owner_id like 'demo-admin-%'`,
  );
  expect(reported?.status).toBe("active");

  // Ver un DNI deja registro (P-76).
  await page.goto("/admin/usuarios?q=ejemplovski");
  await page.getByRole("link", { name: /owner-2@demo-admin/ }).click();
  await page.getByRole("button", { name: "Ver DNI" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Ver DNI" }).click();
  await expect(page.getByTestId("dni-visible")).toHaveText("30999002");
  const [viewed] = await query<{ total: string }>(
    `select count(*) as total from audit_log where action = 'dni_viewed' and entity_id = 'demo-admin-owner-2'`,
  );
  expect(Number(viewed?.total)).toBeGreaterThanOrEqual(1);
  await expectNoHorizontalScroll(page);

  // Exportar órdenes (P-77).
  await page.goto("/admin/ordenes/exportar");
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Descargar planilla" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^ordenes-.*\.csv$/);

  // Cada pantalla entra a 360 píxeles.
  for (const target of [
    "/admin/avisos",
    "/admin/usuarios",
    "/admin/bloqueos",
    "/admin/localidades",
    "/admin/precios",
    "/admin/ordenes",
    "/admin/arrepentimientos",
    "/admin/configuracion",
  ]) {
    const response = await page.goto(target);
    expect(response?.status(), target).toBe(200);
    await expectNoHorizontalScroll(page);
  }
});
