import { expect, test, type Page } from "@playwright/test";
import { query } from "./catalog-db";
import { enterLoginCode, requestCode, uniqueEmail } from "./helpers";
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
 * Lo que puede salir mal mientras se publica: fotos borradas o a medias, sesión vencida, volver
 * desde el pago y fallas del servidor. A 360 píxeles, como el resto.
 */
test.setTimeout(150_000);

// Estas pruebas necesitan que haya publicaciones gratis y no pueden dejar sin ellas a las demás:
// suben el cupo de Luján mientras corren y devuelven lo que usaron.
let founderQuota = 0;

test.beforeAll(async () => {
  const [row] = await query<{ founder_quota_limit: number }>(
    "select founder_quota_limit from localities where slug = 'lujan'",
  );
  founderQuota = row!.founder_quota_limit;
  await query("update localities set founder_quota_limit = 1000 where slug = 'lujan'");
});

test.afterAll(async () => {
  await query(
    `delete from founder_reservations where user_id in
       (select id from "user" where email like 'e2e-recuperar-%')`,
  );
  await query("update localities set founder_quota_limit = $1 where slug = 'lujan'", [
    founderQuota,
  ]);
});

async function toPhotos(page: Page) {
  await startDraft(page);
  await fillLocation(page);
  await fillFeatures(page);
  await fillConditions(page);
}

async function toPlan(page: Page) {
  const email = uniqueEmail("e2e-recuperar");
  await toPhotos(page);
  await choosePhotos(page, 1);
  await waitForReadyPhotos(page, 1);
  await page.getByRole("button", { name: "Continuar al título" }).click();
  await fillTitle(page);
  await login(page, email);
  await fillOwner(page);
  await page.getByRole("button", { name: "Confirmar y seguir" }).click();
  await page.waitForURL("**/publicar/plan");
  return email;
}

async function listingIdOf(email: string) {
  const [row] = await query<{ id: string }>(
    `select l.id from listings l join "user" u on u.id = l.owner_id where u.email = $1`,
    [email],
  );
  return row!.id;
}

const deleteFirstPhoto = (page: Page) =>
  page.getByRole("button", { name: "Borrar la foto 1" }).click();

test.describe("Fotos", () => {
  test("borrar todas y subir otras funciona sin recargar", async ({ page }) => {
    await toPhotos(page);
    await choosePhotos(page, 2);
    await waitForReadyPhotos(page, 2);
    // Volver a entrar: el servidor ya sabe que hay fotos.
    await page.reload();
    await waitForReadyPhotos(page, 2);
    await deleteFirstPhoto(page);
    await waitForReadyPhotos(page, 1);
    await deleteFirstPhoto(page);
    await waitForReadyPhotos(page, 0);

    await choosePhotos(page, 1);
    await expect(page.getByTestId("photo-ready")).toHaveCount(1, { timeout: 20_000 });
  });

  test("una foto borrada no reaparece al volver atrás", async ({ page }) => {
    await toPhotos(page);
    await choosePhotos(page, 2);
    await waitForReadyPhotos(page, 2);
    await deleteFirstPhoto(page);
    await waitForReadyPhotos(page, 1);
    await page.getByRole("button", { name: "Continuar al título" }).click();
    await page.waitForURL("**/publicar/titulo");
    await page.getByRole("link", { name: "Atrás" }).click();
    await page.waitForURL("**/publicar/fotos");
    await expect(page.getByTestId("photo-grid")).toBeVisible();
    await expect(page.getByTestId("photo-ready")).toHaveCount(1);
  });

  test("una foto que quedó a medias se avisa en la vista previa y libera su lugar", async ({
    page,
  }) => {
    const email = await toPlan(page);
    const id = await listingIdOf(email);
    // Lo que deja una recarga en plena subida. Vuelve a borrador para poder entrar al quiz.
    await query("update listings set status = 'draft' where id = $1", [id]);
    await query(
      `insert into listing_photos (listing_id, storage_key, status, position, bytes)
       values ($1, $2, 'pending', 5, 1000)`,
      [id, `photos/${id}/a-medias`],
    );

    await page.goto("/publicar/vista-previa");
    await expect(page.getByText("Una foto no se subió.")).toBeVisible();
    await expectNoHorizontalScroll(page);
    await page.getByRole("link", { name: "Revisala en Fotos" }).click();
    await page.waitForURL("**/publicar/fotos");
    await expect(page.getByText("Una foto no terminó de subir")).toBeVisible();
    await expect
      .poll(async () => {
        const [row] = await query<{ total: number }>(
          "select count(*)::int as total from listing_photos where listing_id = $1",
          [id],
        );
        return row!.total;
      })
      .toBe(1);
  });
});

test("una foto que no subió deja ver y tocar sus dos botones", async ({ page }) => {
  await toPhotos(page);
  await page.route("**/api/uploads/local**", (route) => route.abort());
  await choosePhotos(page, 1);
  const tile = page.getByTestId("photo-uploading");
  await expect(tile).toHaveAttribute("data-status", "error", { timeout: 30_000 });
  // Un botón recortado igual se deja tocar por la prueba: hay que medir que entre entero.
  const box = (await tile.boundingBox())!;
  for (const name of ["Reintentar", "Quitar esta foto"]) {
    const button = (await tile.getByRole("button", { name }).boundingBox())!;
    expect(button.x).toBeGreaterThanOrEqual(box.x);
    expect(button.x + button.width).toBeLessThanOrEqual(box.x + box.width);
    expect(button.y + button.height).toBeLessThanOrEqual(box.y + box.height);
  }
  const message = (await tile.getByRole("alert").boundingBox())!;
  expect(message.y).toBeGreaterThanOrEqual(box.y);
  await expectNoHorizontalScroll(page);
  await tile.getByRole("button", { name: "Quitar esta foto" }).click();
  await expect(tile).toHaveCount(0);
});

test('si se perdió solo la respuesta, "Quitar" no borra la foto ya guardada', async ({ page }) => {
  await toPhotos(page);
  // El servidor confirma la foto, pero la respuesta no llega al celular.
  await page.route(/\/api\/uploads\/[0-9a-f-]{36}$/, async (route) => {
    await route.fetch();
    await route.abort();
  });
  await choosePhotos(page, 1);
  const tile = page.getByTestId("photo-uploading");
  await expect(tile).toHaveAttribute("data-status", "error", { timeout: 30_000 });
  await tile.getByRole("button", { name: "Quitar esta foto" }).click();
  await expect(tile).toHaveCount(0);
  await expect(page.getByTestId("photo-ready")).toHaveCount(1);
  await page.reload();
  await expect(page.getByTestId("photo-ready")).toHaveCount(1);
});

test.describe("Botones y mensajes", () => {
  test("si el servidor falla, lo dice y deja reintentar (no es la conexión)", async ({ page }) => {
    await startDraft(page);
    await fillLocation(page);
    await fillFeatures(page);
    const fail = "**/publicar/condiciones";
    await page.route(fail, (route) =>
      route.request().method() === "POST"
        ? route.fulfill({ status: 500, contentType: "text/plain", body: "boom" })
        : route.continue(),
    );
    const price = page.getByLabel("Precio por mes", { exact: true });
    await price.pressSequentially("450000");
    await page.getByRole("button", { name: "Sin expensas" }).click();
    await page
      .getByRole("group", { name: /^Garantías/ })
      .getByRole("button", { name: "Recibo de sueldo" })
      .click();
    const save = page.getByRole("button", { name: "Guardar y subir fotos" });
    await save.click();
    await expect(page.getByText("Algo falló de nuestro lado")).toBeVisible();
    await expect(page.getByText(/Sin conexión/)).toHaveCount(0);
    await expect(save).toBeEnabled();
  });

  test("si falla al publicar, el botón no queda trabado", async ({ page }) => {
    await toPlan(page);
    // Una excepción de verdad dentro de la acción: la base rechaza guardar la declaración.
    await query(`create or replace function e2e_fail() returns trigger language plpgsql
      as $$ begin raise exception 'falla de prueba'; end $$`);
    await query(`create trigger e2e_fail before insert on declarations
      for each row execute function e2e_fail()`);
    try {
      await page.getByRole("checkbox").check();
      const publish = page.getByRole("button", { name: "Publicar gratis" });
      await publish.click();
      await expect(page.getByText("Algo falló de nuestro lado")).toBeVisible();
      await expect(publish).toBeEnabled();
    } finally {
      await query("drop trigger if exists e2e_fail on declarations");
      await query("drop function if exists e2e_fail()");
    }
  });

  test("después de publicar, el inicio deja empezar otra", async ({ page }) => {
    await toPlan(page);
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Publicar gratis" }).click();
    await page.waitForURL("**/mi-cuenta/avisos/*?regalo=1");

    await page.goto("/publicar");
    await expect(page.getByRole("link", { name: "Seguir con mi publicación" })).toHaveCount(0);
    await page.getByRole("link", { name: "Publicar mi propiedad" }).click();
    await page.getByRole("radio", { name: "Depto" }).click();
    await page.waitForURL("**/publicar/ubicacion");
  });

  test("volver atrás desde Mercado Pago deja el botón de pagar coherente", async ({ page }) => {
    await query("update localities set founder_quota_limit = 0 where slug = 'lujan'");
    try {
      await toPlan(page);
      const checkbox = page.getByRole("checkbox");
      const pay = page.getByRole("button", { name: "Pagar con Mercado Pago" });
      // Un 204 deja la pantalla donde está, como la muestra el celular al volver sin recargar.
      await page.route("**/dev/mercadopago/checkout?*", (route) => route.fulfill({ status: 204 }));
      await checkbox.check();
      // Hay que esperar a que de verdad intente irse: el botón dice "Yendo…" desde antes.
      const left = page.waitForResponse("**/dev/mercadopago/checkout?*");
      await pay.click();
      await left;
      await expect(page.getByRole("button", { name: "Yendo a Mercado Pago…" })).toBeDisabled();
      await page.evaluate(() =>
        window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })),
      );
      await expect(pay).toBeEnabled();

      // Y si el navegador recarga al volver, la casilla arranca igual que el botón.
      await page.unroute("**/dev/mercadopago/checkout?*");
      // La navegación del 204 quedó sin terminar para el navegador de la prueba: se arranca limpio.
      await page.reload();
      await checkbox.check();
      await pay.click();
      await page.waitForURL("**/dev/mercadopago/checkout?order=*");
      await page.goBack();
      await page.waitForURL("**/publicar/plan");
      await expect(async () => {
        expect(await pay.isEnabled()).toBe(await checkbox.isChecked());
      }).toPass({ timeout: 10_000 });
    } finally {
      await query("update localities set founder_quota_limit = 1000 where slug = 'lujan'");
    }
  });

  test("con la sesión cerrada en el último paso, pide entrar y vuelve a la publicación", async ({
    context,
    page,
  }) => {
    const email = await toPlan(page);
    await context.clearCookies({ name: /better-auth/ });
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Publicar gratis" }).click();
    await page.waitForURL(/\/ingresar\?volver=/);
    await expect(
      page.getByRole("heading", { name: "Entrá para seguir con tu publicación" }),
    ).toBeVisible();
    await expectNoHorizontalScroll(page);

    // El inicio también la recuerda, en vez de ofrecer empezar de cero.
    await page.goto("/publicar");
    await page.getByRole("link", { name: "Seguir con mi publicación" }).click();
    await page.waitForURL(/\/ingresar\?volver=/);
    await page.getByRole("link", { name: "Entrar con un código por email" }).click();
    await requestCode(page, email);
    await enterLoginCode(page, email);
    await page.waitForURL("**/publicar/plan");

    // Elegir el tipo sin sesión no puede arrancar otra publicación por encima de esta.
    await context.clearCookies({ name: /better-auth/ });
    await page.goto("/publicar/tipo");
    await page.waitForURL(/\/ingresar\?volver=/);
  });

  test("si se va a editar mientras espera las fotos, no se envía sola", async ({ page }) => {
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/api/uploads/local**", async (route) => {
      await held;
      await route.continue();
    });
    const email = uniqueEmail("e2e-recuperar");
    await toPhotos(page);
    await choosePhotos(page, 1);
    await page.getByRole("button", { name: "Continuar al título" }).click();
    await fillTitle(page);
    await login(page, email);
    await fillOwner(page);
    await page.getByRole("button", { name: "Confirmar y seguir" }).click();
    await expect(page.getByRole("button", { name: /Esperando 1 foto/ })).toBeVisible();
    await page.getByRole("button", { name: "Editar" }).click();
    await page.getByRole("link", { name: "Fotos" }).click();
    await page.waitForURL("**/publicar/fotos");
    release();
    await waitForReadyPhotos(page, 1);
    // Tiempo de sobra para que, si quedó escuchando, mande y cambie de pantalla.
    await page.waitForTimeout(3000);
    await expect(page).toHaveURL(/\/publicar\/fotos$/);
    const [row] = await query<{ status: string }>("select status from listings where id = $1", [
      await listingIdOf(email),
    ]);
    expect(row!.status).toBe("draft");
  });

  test("si se corta la red al pedir el código, el botón vuelve", async ({ page }) => {
    await page.goto("/ingresar/codigo?volver=%2Fpublicar");
    await page.getByLabel("Tu email").fill(uniqueEmail("e2e-corte"));
    await expect(page.locator('input[name="cf-turnstile-response"]')).toHaveValue(/.+/);
    await page.route("**/api/auth/**", (route) => route.abort());
    const send = page.getByRole("button", { name: "Enviar código de acceso" });
    await send.click();
    await expect(page.getByText("Se cortó la conexión. Probá de nuevo.")).toBeVisible();
    await expect(send).toBeEnabled();
  });
});
