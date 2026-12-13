import { expect, test, type Locator } from "@playwright/test";
import { visibleCodes } from "./catalog-db";
import { ADMIN_EMAIL, signIn } from "./helpers";
import { expectNoHorizontalScroll, startDraft } from "./publish-helpers";

/**
 * Sin WebGL2 MapLibre no puede crear el mapa. Tiene que quedar un aviso en su lugar y el resto de la
 * pantalla tiene que seguir andando.
 */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      value(this: HTMLCanvasElement, type: string, options?: unknown) {
        return type === "webgl2" ? null : Reflect.apply(getContext, this, [type, options]);
      },
    });
  });
});

/** `toBeVisible` no ve lo que queda debajo de la barra fija: acá se mira qué hay en ese punto. */
const isUncovered = (target: Locator) =>
  target.evaluate((element) => {
    const { x, y, height } = element.getBoundingClientRect();
    return element.contains(document.elementFromPoint(x + 8, y + height / 2));
  });

test("P-04 ficha sin mapa: avisa y se puede contactar igual", async ({ page }) => {
  const [code] = await visibleCodes("lujan");
  await page.goto(`/propiedad/${code}`);
  await page.getByTestId("zone-map").scrollIntoViewIfNeeded();
  await expect(page.getByTestId("map-unavailable")).toContainText("No pudimos mostrar el mapa");
  await expect(page.getByRole("heading", { name: "Condiciones" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Contactar por WhatsApp" }).first()).toBeVisible();
  await expectNoHorizontalScroll(page);
});

test("P-22 ubicación sin mapa: avisa y explica por qué no se puede guardar", async ({ page }) => {
  // La altura de un celular chico con las barras del navegador.
  await page.setViewportSize({ width: 360, height: 664 });
  await startDraft(page);
  await page.getByLabel("Localidad", { exact: true }).selectOption({ label: "Luján" });
  await expect(page.getByTestId("map-unavailable")).toContainText("desde otro celular");
  await expect(page.getByText("Mové el mapa hasta que el pin")).toHaveCount(0);
  await page.getByRole("button", { name: "Guardar ubicación" }).click();
  const error = page.getByText("Sin el mapa no podemos guardar la ubicación.");
  await expect.poll(() => isUncovered(error)).toBe(true);
  await expect(page).toHaveURL(/\/publicar\/ubicacion$/);
  await expectNoHorizontalScroll(page);
});

test("P-79 admin sin mapa: no crea nada con un centro que nadie eligió", async ({ page }) => {
  await signIn(page, ADMIN_EMAIL, "/mi-cuenta");
  await page.goto("/admin/localidades/nueva");
  await expect(page.getByTestId("map-unavailable")).toBeVisible();
  await expect(page.getByText("Sin el mapa no se puede elegir el centro.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Crear localidad" })).toBeDisabled();

  await page.goto("/admin/localidades");
  await page.getByRole("link", { name: "Luján" }).first().click();
  await page.getByRole("button", { name: "Agregar barrio" }).click();
  const dialog = page.getByRole("alertdialog");
  await dialog.getByLabel("Nombre", { exact: true }).fill("Barrio de prueba");
  await expect(dialog.getByTestId("map-unavailable")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Agregar" })).toBeDisabled();
});
