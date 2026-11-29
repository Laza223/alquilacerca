import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { readEmail, readLoginCode, requestCode, uniqueEmail } from "./helpers";

/**
 * M2 · Publicación, a 360 píxeles y con el navegador de Instagram (el canal principal de los dueños).
 * Las fotos se suben al almacenamiento local; la verificación anti-bot usa la clave de prueba.
 */
const INSTAGRAM_ANDROID =
  "Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.135 Mobile Safari/537.36 Instagram 360.0.0.52.192 Android (34/14; 450dpi; 1080x2340; samsung; SM-A546E; a54x; s5e8835; es_AR; 674117118)";

test.use({ userAgent: INSTAGRAM_ANDROID });
// Cada prueba recorre varios pasos con subidas reales: más tiempo que el de una página.
test.setTimeout(120_000);

const COLORS = ["#0f766e", "#d97706", "#334155", "#be123c", "#4d7c0f", "#7c3aed"];

async function photo(index: number) {
  const buffer = await sharp({
    create: { width: 1200, height: 900, channels: 3, background: COLORS[index % COLORS.length]! },
  })
    .jpeg({ quality: 80 })
    .toBuffer();
  return { name: `foto-${index + 1}.jpg`, mimeType: "image/jpeg", buffer };
}

const photos = (count: number) => Promise.all(Array.from({ length: count }, (_, i) => photo(i)));

/** DNI y WhatsApp distintos en cada corrida: así un aviso no choca con el de otra prueba. */
function randomDni() {
  return String(20_000_000 + Math.floor(Math.random() * 29_000_000));
}
/** Apellido que no aparece en ningún texto del sitio (la prueba de privacidad lo busca en el HTML). */
function randomLastName() {
  const letters = "bcdfghjklmnpqrstvwxz";
  const tail = Array.from({ length: 8 }, () => letters[Math.floor(Math.random() * letters.length)]);
  return `Zq${tail.join("")}`;
}
function randomWhatsapp() {
  return `2323 ${String(400_000 + Math.floor(Math.random() * 599_999))}`;
}

function group(page: Page, name: RegExp) {
  return page.getByRole("group", { name });
}

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

async function startDraft(page: Page) {
  await page.goto("/publicar");
  await expect(
    page.getByRole("heading", { name: "Publicá tu alquiler, sin intermediarios" }),
  ).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.getByRole("link", { name: "Publicar mi propiedad" }).click();
  await page.getByRole("radio", { name: "Depto" }).click();
  await page.waitForURL("**/publicar/ubicacion");
}

async function fillLocation(page: Page) {
  await page.getByLabel("Localidad", { exact: true }).selectOption({ label: "Luján" });
  const map = page.getByTestId("location-map");
  await expect(map).toBeVisible();
  await expect(page.getByTestId("location-map-canvas")).toHaveAttribute("data-ready", "true", {
    timeout: 20_000,
  });
  // El pin queda fijo en el centro: se ubica moviendo el mapa (acá, con las flechas del teclado).
  await map.locator("canvas").focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowDown");
  await expect(page.getByText("Los inquilinos van a ver una zona aproximada")).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.getByRole("button", { name: "Seguir" }).click();
  await page.waitForURL("**/publicar/caracteristicas");
}

async function fillFeatures(page: Page) {
  await group(page, /^Ambientes/)
    .getByRole("button", { name: "2", exact: true })
    .click();
  await group(page, /^Dormitorios/)
    .getByRole("button", { name: "1", exact: true })
    .click();
  await group(page, /^Baños/)
    .getByRole("button", { name: "1", exact: true })
    .click();
  for (const legend of [/cochera/, /patio/, /mascotas/, /amoblado/]) {
    await group(page, legend).getByRole("button", { name: "No" }).click();
  }
  await expectNoHorizontalScroll(page);
  await page.getByRole("button", { name: "Seguir" }).click();
  await page.waitForURL("**/publicar/condiciones");
}

async function fillConditions(page: Page) {
  const price = page.getByLabel("Precio por mes", { exact: true });
  await price.pressSequentially("450000");
  await expect(price).toHaveValue("450.000");
  await page.getByRole("button", { name: "Sin expensas" }).click();
  await group(page, /^Garantías/)
    .getByRole("button", { name: "Recibo de sueldo" })
    .click();
  await expectNoHorizontalScroll(page);
  await page.getByRole("button", { name: "Seguir" }).click();
  await page.waitForURL("**/publicar/fotos");
}

async function choosePhotos(page: Page, count: number) {
  await page.getByTestId("photo-input").setInputFiles(await photos(count));
}

async function waitForReadyPhotos(page: Page, count: number) {
  await expect(page.getByTestId("photo-ready")).toHaveCount(count, { timeout: 60_000 });
}

async function fillTitle(page: Page, description?: string) {
  await page.waitForURL("**/publicar/titulo");
  await expect(page.getByLabel("Título", { exact: true })).toHaveValue(
    /Depto 2 ambientes en Luján/,
  );
  if (description) await page.getByLabel(/Descripción/).fill(description);
  await page.getByRole("button", { name: "Seguir" }).click();
  await page.waitForURL("**/publicar/tus-datos");
}

async function login(page: Page, email: string) {
  await expect(page.getByRole("heading", { name: "Ingresá para seguir" })).toBeVisible();
  await page.getByRole("link", { name: "Recibir un código por email" }).click();
  await requestCode(page, email);
  await page.getByLabel("Código de 6 números").fill(await readLoginCode(email));
}

async function fillOwner(page: Page) {
  await page.waitForURL("**/publicar/tus-datos");
  await expect(page.getByRole("heading", { name: "Tus datos" })).toBeVisible();
  await page.getByLabel("Nombre", { exact: true }).fill("Ana");
  await page.getByLabel("Apellido", { exact: true }).fill(randomLastName());
  await page.getByLabel("DNI", { exact: true }).fill(randomDni());
  const whatsapp = page.getByLabel("WhatsApp", { exact: true });
  await whatsapp.fill("123");
  await page.getByRole("button", { name: "Ver cómo queda" }).click();
  await expect(page.getByText(/Revisá el teléfono.*Por ejemplo/)).toBeVisible();
  await whatsapp.fill(randomWhatsapp());
  await expect(page.getByRole("link", { name: "Probá tu WhatsApp" })).toHaveAttribute(
    "href",
    /^https:\/\/wa\.me\/5492323\d{6}$/,
  );
  await expectNoHorizontalScroll(page);
  await page.getByRole("button", { name: "Ver cómo queda" }).click();
  await page.waitForURL("**/publicar/vista-previa");
}

test.describe("Publicar un aviso", () => {
  test("del inicio a la vista previa y a pagar, con login en el paso de tus datos", async ({
    page,
  }) => {
    const email = uniqueEmail("e2e-publicar");
    await startDraft(page);
    await fillLocation(page);
    await fillFeatures(page);
    await fillConditions(page);

    await choosePhotos(page, 3);
    await waitForReadyPhotos(page, 3);
    await expect(page.getByTestId("photo-ready").first()).toContainText("Portada");
    // Reordenar: la segunda pasa a ser la portada.
    await page.getByRole("button", { name: "Mover la foto 2 antes" }).click();
    await expectNoHorizontalScroll(page);
    await page.getByRole("button", { name: "Seguir" }).click();

    await fillTitle(page);
    await login(page, email);
    await fillOwner(page);

    // Vista previa: la ficha sin compartir ni reportar, y el botón de WhatsApp inactivo.
    await expect(page.getByText("Así se va a ver tu aviso")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /Depto 2 ambientes en Luján/, level: 1 }),
    ).toBeVisible();
    await expect(page.getByText("Reportar este aviso")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Contactar por WhatsApp" }).first(),
    ).toBeDisabled();
    await expect(page.locator("body")).not.toContainText("2323");
    await expectNoHorizontalScroll(page);

    await page.getByRole("button", { name: "Continuar" }).click();
    await page.waitForURL("**/publicar/plan");
    await expect(page.getByRole("heading", { name: "Tu aviso está listo" })).toBeVisible();
    await expect(page.getByText("No se cobró nada.")).toBeVisible();
    await expectNoHorizontalScroll(page);

    // Al asociarse el borrador, llegó el email para seguir desde otro dispositivo.
    const resume = await readEmail(email, /Tu aviso quedó guardado/);
    expect(resume.text).toMatch(/\/publicar\/retomar\/[\w-]+/);
  });

  test("con datos de contacto en la descripción queda en revisión y no pasa a pagar", async ({
    page,
  }) => {
    await startDraft(page);
    await fillLocation(page);
    await fillFeatures(page);
    await fillConditions(page);
    await choosePhotos(page, 1);
    await waitForReadyPhotos(page, 1);
    await page.getByRole("button", { name: "Seguir" }).click();
    await fillTitle(page, "Lindo depto. Llamame al 11 5555-1234 o escribime a dueno@example.com");
    await login(page, uniqueEmail("e2e-revision"));
    await fillOwner(page);

    await page.getByRole("button", { name: "Continuar" }).click();
    await page.waitForURL("**/publicar/en-revision");
    await expect(page.getByRole("heading", { name: "Estamos revisando tu aviso" })).toBeVisible();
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
    await again.getByRole("link", { name: "Seguir con mi aviso" }).click();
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
    await page.getByRole("button", { name: "Seguir" }).click();
    await fillTitle(page);
    await login(page, email);
    await page.waitForURL("**/publicar/tus-datos");

    const resume = await readEmail(email, /Tu aviso quedó guardado/);
    const link = /\/publicar\/retomar\/[\w-]+/.exec(resume.text)![0];

    // Otro dispositivo: sin sesión, el enlace pide ingresar con esa cuenta y después abre el aviso.
    const other = await browser.newContext({
      userAgent: INSTAGRAM_ANDROID,
      viewport: { width: 360, height: 760 },
    });
    const second = await other.newPage();
    await second.goto(link);
    await second.waitForURL(/\/ingresar\?volver=/);
    await second.getByRole("link", { name: "Recibir un código por email" }).click();
    await requestCode(second, email);
    await second.getByLabel("Código de 6 números").fill(await readLoginCode(email));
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
    await expect(page.getByText("Podés subir hasta 10 fotos por aviso")).toBeVisible();
    await expect(
      page.getByTestId("photo-uploading").or(page.getByTestId("photo-ready")),
    ).toHaveCount(10);
    await expect(page.getByRole("button", { name: "Sumar más fotos" })).toBeDisabled();

    // Se puede avanzar mientras suben: la línea de arriba muestra cuántas faltan.
    await page.getByRole("button", { name: "Seguir" }).click();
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
