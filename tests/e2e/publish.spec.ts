import { expect, test } from "@playwright/test";
import { query } from "./catalog-db";
import { enterLoginCode, readEmail, requestCode, uniqueEmail } from "./helpers";
import {
  group,
  expectNoHorizontalScroll,
  expectNothingOffScreen,
  startDraft,
  fillLocation,
  fillFeatures,
  fillConditions,
  choosePhotos,
  waitForReadyPhotos,
  fillTitle,
  login,
  fillOwner,
} from "./publish-helpers";

/**
 * M2 · Publicación, a 360 píxeles y con el navegador de Instagram (el canal principal de los dueños).
 * Las fotos se suben al almacenamiento local; la verificación anti-bot usa la clave de prueba.
 */
const INSTAGRAM_ANDROID =
  "Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.135 Mobile Safari/537.36 Instagram 360.0.0.52.192 Android (34/14; 450dpi; 1080x2340; samsung; SM-A546E; a54x; s5e8835; es_AR; 674117118)";

test.use({ userAgent: INSTAGRAM_ANDROID });
// Cada prueba recorre varios pasos con subidas reales: más tiempo que el de una página.
test.setTimeout(120_000);

test.describe("Publicar una propiedad", () => {
  test("del inicio a la vista previa y a pagar, con login en el paso de tus datos", async ({
    page,
  }) => {
    const email = uniqueEmail("e2e-publicar");
    await startDraft(page);
    // En el quiz no hay pie: sumaba scroll y hacía perder el campo que se estaba completando.
    await expect(page.getByRole("contentinfo")).toHaveCount(0);
    await fillLocation(page);
    await fillFeatures(page);
    await fillConditions(page);

    await choosePhotos(page, 3);
    await waitForReadyPhotos(page, 3);
    await expect(page.getByTestId("photo-ready").first()).toContainText("Portada");
    // Reordenar: la segunda pasa a ser la portada.
    await page.getByRole("button", { name: "Mover la foto 2 antes" }).click();
    await expectNoHorizontalScroll(page);
    await page.getByRole("button", { name: "Continuar al título" }).click();

    await fillTitle(page);
    await login(page, email);
    await fillOwner(page);

    // Vista previa: la ficha sin compartir ni reportar, y el botón de WhatsApp inactivo.
    await expect(page.getByText("Así se va a ver tu publicación")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /Depto 2 ambientes en Luján/, level: 1 }),
    ).toBeVisible();
    await expect(page.getByText("3 meses de adelanto")).toBeVisible();
    await expect(page.getByText("Reportar esta propiedad")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Contactar por WhatsApp" }).first(),
    ).toBeDisabled();
    await expect(page.locator("body")).not.toContainText("2323");
    await expectNoHorizontalScroll(page);
    // La barra fija de abajo ("Editar" y "Confirmar y seguir") entra completa, a 360 y a 320.
    await expectNothingOffScreen(page);
    await page.setViewportSize({ width: 320, height: 640 });
    await expectNothingOffScreen(page);
    await page.setViewportSize({ width: 360, height: 760 });

    await page.getByRole("button", { name: "Confirmar y seguir" }).click();
    await page.waitForURL("**/publicar/plan");
    // Luján tiene precios de prueba: P-30 ofrece publicar gratis (publicar y pagar se prueban en publish-and-pay).
    await expect(
      page.getByRole("heading", { name: "Tu publicación está lista para publicarse" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Publicar gratis" })).toBeDisabled();
    await expectNoHorizontalScroll(page);
    // Donde se cobra el pie sigue: ahí están los botones de arrepentimiento y de baja.
    await expect(
      page.getByRole("contentinfo").getByRole("link", { name: "Botón de arrepentimiento" }),
    ).toBeVisible();

    // Al asociarse el borrador, llegó el email para seguir desde otro dispositivo.
    const resume = await readEmail(email, /Tu publicación quedó guardada/);
    expect(resume.text).toMatch(/\/publicar\/retomar\/[\w-]+/);
  });

  test("con una identidad bloqueada queda en revisión y no pasa a publicar", async ({ page }) => {
    await startDraft(page);
    await fillLocation(page);
    await fillFeatures(page);
    await fillConditions(page);
    await choosePhotos(page, 1);
    await waitForReadyPhotos(page, 1);
    await page.getByRole("button", { name: "Continuar al título" }).click();
    await fillTitle(page);
    const email = uniqueEmail("e2e-revision");
    await query("insert into blocked_identities (kind, value) values ('email', $1)", [email]);
    await login(page, email);
    await fillOwner(page);

    await page.getByRole("button", { name: "Confirmar y seguir" }).click();
    await page.waitForURL("**/publicar/en-revision");
    await expect(
      page.getByRole("heading", { name: "Estamos revisando tu publicación" }),
    ).toBeVisible();
    await expect(page.getByText("No se cobró nada.")).toBeVisible();

    // Un aviso en revisión nunca ve la pantalla de pago ni vuelve al quiz.
    await page.goto("/publicar/plan");
    await page.waitForURL("**/publicar/en-revision");
    await page.goto("/publicar/titulo");
    await page.waitForURL("**/publicar/en-revision");
  });

  test("cerrar y volver retoma el aviso en el paso que falta, con lo cargado", async ({
    context,
    page,
  }) => {
    await startDraft(page);
    await fillLocation(page);
    // Lo elegido y no guardado queda en el navegador.
    await group(page, /^Ambientes/)
      .getByRole("button", { name: "3", exact: true })
      .click();
    await page.close();

    const again = await context.newPage();
    await again.goto("/publicar");
    await again.getByRole("link", { name: "Seguir con mi publicación" }).click();
    await again.waitForURL("**/publicar/caracteristicas");
    await expect(
      group(again, /^Ambientes/).getByRole("button", { name: "3", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await again.getByRole("link", { name: "Atrás" }).click();
    await again.waitForURL("**/publicar/ubicacion");
    await expect(again.getByLabel("Localidad", { exact: true })).toHaveValue(/.+/);
    await expect(
      again.getByLabel("Localidad", { exact: true }).locator("option:checked"),
    ).toHaveText("Luján");
  });

  test("el enlace del email abre el borrador en otro dispositivo con la misma cuenta", async ({
    page,
    browser,
  }) => {
    const email = uniqueEmail("e2e-retomar");
    await startDraft(page);
    await fillLocation(page);
    await fillFeatures(page);
    await fillConditions(page);
    await choosePhotos(page, 1);
    await waitForReadyPhotos(page, 1);
    await page.getByRole("button", { name: "Continuar al título" }).click();
    await fillTitle(page);
    await login(page, email);
    await page.waitForURL("**/publicar/tus-datos");

    const resume = await readEmail(email, /Tu publicación quedó guardada/);
    const link = /\/publicar\/retomar\/[\w-]+/.exec(resume.text)![0];

    // Otro dispositivo: sin sesión, el enlace pide ingresar con esa cuenta y después abre el aviso.
    const other = await browser.newContext({
      userAgent: INSTAGRAM_ANDROID,
      viewport: { width: 360, height: 760 },
    });
    const second = await other.newPage();
    await second.goto(link);
    await second.waitForURL(/\/ingresar\?volver=/);
    await second.getByRole("link", { name: "Entrar con un código por email" }).click();
    await requestCode(second, email);
    await enterLoginCode(second, email);
    await second.waitForURL("**/publicar/tus-datos");
    await expect(second.getByRole("heading", { name: "Tus datos" })).toBeVisible();
    await other.close();
  });

  test("diez fotos con red lenta: se puede seguir mientras suben y la once no entra", async ({
    page,
  }) => {
    await startDraft(page);
    await fillLocation(page);
    await fillFeatures(page);
    await fillConditions(page);

    // Red lenta: cada subida tarda en llegar al almacenamiento.
    await page.route("**/api/uploads/local**", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1_500));
      await route.continue();
    });
    await choosePhotos(page, 11);
    await expect(page.getByText("Podés subir hasta 10 fotos por publicación")).toBeVisible();
    await expect(
      page.getByTestId("photo-uploading").or(page.getByTestId("photo-ready")),
    ).toHaveCount(10);
    await expect(page.getByRole("button", { name: "Sumar más fotos" })).toBeDisabled();

    // Se puede avanzar mientras suben: la línea de arriba muestra cuántas faltan.
    await page.getByRole("button", { name: "Continuar al título" }).click();
    await page.waitForURL("**/publicar/titulo");
    await expect(page.getByText(/Subiendo \d+ fotos?…/)).toBeVisible();
    await expect(page.getByLabel("Título", { exact: true })).toBeEditable();
    await expect(page.getByText(/Subiendo \d+ fotos?…/)).toHaveCount(0, { timeout: 60_000 });

    await page.getByRole("link", { name: "Atrás" }).click();
    await page.waitForURL("**/publicar/fotos");
    await waitForReadyPhotos(page, 10);
    await expectNoHorizontalScroll(page);
  });
});
