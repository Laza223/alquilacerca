/**
 * Lo que de verdad les llega a PostHog y a Sentry (ver docs/designs/moderacion-y-privacidad.md).
 * Un receptor local hace de los dos: PostHog le llega a través de `/ingest`, como en producción, y
 * Sentry directo desde el navegador y desde el servidor. Todos los datos son inventados o de prueba.
 */
import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import { gunzipSync } from "node:zlib";
import { expect, test, type Page } from "@playwright/test";
import { visibleCodes } from "./catalog-db";
import { TELEMETRY_PORT } from "./telemetry-env";

const TOKEN = "enlace-inventado-de-un-solo-toque-para-las-pruebas";
const RESUME_TOKEN = "enlace-inventado-para-retomar-el-borrador-de-prueba";
const OWNER_PHONE = "5491123456789";
const COOKIE_VALUE = "cookie-inventada-del-sitio";
// Alcanza para que el sitio, en el navegador, se crea con sesión.
const FAKE_SESSION = {
  session: { id: "sesion", userId: "persona", expiresAt: "2099-01-01T00:00:00.000Z" },
  user: { id: "persona", name: "Persona de prueba", email: "persona@example.com" },
};

type Received = { kind: "posthog" | "sentry"; headers: IncomingHttpHeaders; text: string };

const received: Received[] = [];
let sink: Server;

function decode(body: Buffer): string {
  if (body[0] === 0x1f && body[1] === 0x8b) return gunzipSync(body).toString("utf8");
  const text = body.toString("utf8");
  if (!text.startsWith("data=")) return text;
  return Buffer.from(decodeURIComponent(text.slice("data=".length)), "base64").toString("utf8");
}

// Un proyecto de PostHog con todo prendido en el panel. Hoy el sitio ni lo consulta; si alguien
// vuelve a dejar que PostHog lea esa configuración, la prueba lo agarra con todo encendido.
const REMOTE_CONFIG = JSON.stringify({
  supportedCompression: ["gzip-js"],
  autocapture_opt_out: false,
  autocaptureExceptions: true,
  capturePerformance: true,
  captureDeadClicks: true,
  heatmaps: true,
  hasFeatureFlags: false,
});

const sentTo = (kind: Received["kind"]) =>
  received
    .filter((request) => request.kind === kind)
    .map((request) => request.text)
    .join("\n");

const count = (text: string, part: string) => text.split(part).length - 1;

test.beforeAll(async ({ playwright }, testInfo) => {
  sink = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const url = request.url ?? "";
    const kind = url.startsWith("/api/1/envelope") ? "sentry" : "posthog";
    received.push({
      kind,
      headers: request.headers,
      text: `${url}\n${decode(Buffer.concat(chunks))}`,
    });
    response.setHeader("access-control-allow-origin", "*");
    response.setHeader("access-control-allow-headers", "*");
    response.setHeader("content-type", "application/json");
    response.end(url.includes("/config") ? REMOTE_CONFIG : "{}");
  });
  await new Promise<void>((resolve) => sink.listen(TELEMETRY_PORT, "127.0.0.1", resolve));

  // Si Playwright reusó un `pnpm dev` que ya estaba andando, ese sitio no manda acá.
  const site = await playwright.request.newContext({ baseURL: testInfo.project.use.baseURL });
  await site.get("/ingest/comprobacion");
  await site.dispose();
  if (!received.some((request) => request.text.startsWith("/comprobacion"))) {
    throw new Error(
      "El sitio no manda al receptor de prueba. Cerrá el `pnpm dev` que tengas andando (o recompilá " +
        "con las variables de tests/e2e/telemetry-env.ts) y volvé a correr las pruebas.",
    );
  }
});

test.afterAll(() => {
  sink.closeAllConnections();
  sink.close();
});

test.beforeEach(async ({ page }) => {
  received.length = 0;
  // PostHog descarta lo que viene de un navegador automatizado: sin esto no mandaría nada.
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false });
    Object.defineProperty(Navigator.prototype, "userAgentData", { get: () => undefined });
  });
});

async function waitForPageviews(page: Page, total: number) {
  await expect
    .poll(() => count(sentTo("posthog"), '"event":"$pageview"'), { timeout: 20_000 })
    .toBeGreaterThanOrEqual(total);
}

test("PostHog no recibe el número del dueño, los tokens ni las cookies", async ({
  page,
  context,
  baseURL,
}) => {
  test.setTimeout(180_000);
  await context.route("https://wa.me/**", (route) => route.fulfill({ body: "ok" }));
  const [code] = await visibleCodes("lujan");
  await context.addCookies([
    { name: "better-auth.session_token", value: COOKIE_VALUE, url: baseURL! },
    { name: "cookie_de_prueba", value: COOKIE_VALUE, url: baseURL! },
  ]);
  // Sesión y contacto simulados: el botón de WhatsApp es el real y la prueba no tiene que ingresar
  // (el ingreso frena los intentos seguidos y la volvía inestable).
  await page.route("**/api/auth/get-session**", (route) => route.fulfill({ json: FAKE_SESSION }));
  await page.route("**/api/contact", (route) =>
    route.fulfill({ json: { whatsappUrl: `https://wa.me/${OWNER_PHONE}?text=hola` } }),
  );

  await page.goto(`/a/${TOKEN}`);
  await waitForPageviews(page, 1);
  const resumePath = `/publicar/retomar/${RESUME_TOKEN}`;
  await page.goto(`/ingresar?volver=${encodeURIComponent(resumePath)}`);
  await waitForPageviews(page, 2);
  // En un navegador automatizado, PostHog descarta el aviso de salida al cambiar de página de
  // verdad: se dispara el mismo evento a mano. Se repite porque `pnpm dev` a veces recarga solo.
  await expect
    .poll(
      async () => {
        await page
          .evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide")))
          .catch(() => undefined);
        return sentTo("posthog");
      },
      { timeout: 30_000, intervals: [2_000] },
    )
    .toContain("$pageleave");
  // Desde acá la dirección con el token pasa a ser la página de origen (referrer).
  await page.evaluate((path) => window.location.assign(path), `/propiedad/${code}`);
  await page.waitForURL(/\/propiedad\//);
  await waitForPageviews(page, 3);

  await page.getByRole("button", { name: "Contactar por WhatsApp" }).last().click();
  const link = page.getByTestId("open-whatsapp");
  await expect(link).toBeVisible({ timeout: 20_000 });
  expect(await link.getAttribute("href")).toContain(OWNER_PHONE);
  const popup = context.waitForEvent("page");
  await link.click();
  await (await popup).close();

  // Los envíos salen en orden: cuando llega esta vista, lo del clic ya llegó.
  await page.goto("/buscar?marca=fin-de-la-prueba");
  await expect
    .poll(() => sentTo("posthog"), { timeout: 20_000 })
    .toContain("marca=fin-de-la-prueba");

  const sent = sentTo("posthog");
  expect(sent).toContain("$pageleave");
  expect.soft(sent, "teléfono del dueño").not.toContain(OWNER_PHONE.slice(-10));
  expect.soft(sent, "token de un toque").not.toContain(TOKEN);
  expect.soft(sent, "token para retomar").not.toContain(RESUME_TOKEN);
  // Las consultas de flags y de configuración no pasan por el filtro: no tiene que haber ninguna.
  const posthog = received.filter((request) => request.kind === "posthog");
  const unfiltered = posthog.filter((request) => /^\/(flags|array)\//.test(request.text));
  expect.soft(unfiltered.length, "consultas que no pasan por el filtro").toBe(0);
  const headers = posthog.map((request) => request.headers);
  expect.soft(headers.filter((h) => h.cookie !== undefined).length, "pedidos con cookies").toBe(0);
  expect.soft(headers.filter((h) => h.referer !== undefined).length, "pedidos con origen").toBe(0);
});

test("Sentry en el navegador no recibe tokens, teléfonos ni nombres", async ({ page }) => {
  test.setTimeout(90_000);
  // El servidor decide qué visitas se miden: con una traza ya muestreada, esta se mide seguro.
  await page.setExtraHTTPHeaders({ "sentry-trace": `${"ef".repeat(16)}-${"cd".repeat(8)}-1` });
  await page.goto(`/a/${TOKEN}`);

  // Sentry se baja después de cargar la página: se repite el fallo hasta que lo toma.
  let attempt = 0;
  await expect
    .poll(
      async () => {
        await page.evaluate(
          (n) => {
            setTimeout(() => {
              throw new Error(`fallo-de-prueba-${n} con +5491123456789`);
            });
          },
          (attempt += 1),
        );
        return sentTo("sentry");
      },
      { timeout: 30_000, intervals: [1_000] },
    )
    .toContain("fallo-de-prueba");

  // Sentry anota lo que se toca con sus etiquetas: la del menú de cuenta lleva el nombre.
  await page.evaluate(() => {
    const button = document.createElement("button");
    button.setAttribute("aria-label", "Tu cuenta: Ana Inventada");
    button.textContent = "cuenta de prueba";
    document.body.prepend(button);
  });
  await page.getByText("cuenta de prueba").click();
  await page.evaluate(() => {
    setTimeout(() => {
      throw new Error("despues-del-clic");
    });
  });
  await expect.poll(() => sentTo("sentry"), { timeout: 20_000 }).toContain("despues-del-clic");
  await expect.poll(() => sentTo("sentry"), { timeout: 30_000 }).toContain('"pageload"');

  const sent = sentTo("sentry");
  expect.soft(sent, "token de un toque").not.toContain(TOKEN);
  expect.soft(sent, "teléfono").not.toContain("5491123456789");
  expect(sent, "el rastro del clic tiene que viajar").toContain("ui.click");
  expect.soft(sent, "nombre en una etiqueta").not.toContain("Ana Inventada");
});

test("Sentry en el servidor mide los pedidos sin llevarse el token ni las cookies", async ({
  request,
}) => {
  test.setTimeout(90_000);
  const traceId = "ab".repeat(16);
  const headers = {
    "sentry-trace": `${traceId}-${"cd".repeat(8)}-1`,
    cookie: "ac_draft=cookie-borrador-inventada; ac_device=cookie-dispositivo-inventada",
  };
  await request.get(`/a/${TOKEN}?code=codigo-inventado`, { headers });
  await request.get(`/publicar/retomar/${RESUME_TOKEN}`, { headers, maxRedirects: 0 });
  // Lo que se escribe en el buscador de zonas viaja en la consulta de la dirección.
  await request.get("/api/zonas?q=Calle+Buscada+123", { headers });
  await expect.poll(() => sentTo("sentry"), { timeout: 30_000 }).toContain(traceId);
  // Los tiempos salen en tandas: se espera la que sigue.
  await new Promise((resolve) => setTimeout(resolve, 6_000));

  const sent = sentTo("sentry");
  expect.soft(sent, "token de un toque").not.toContain(TOKEN);
  expect.soft(sent, "token para retomar").not.toContain(RESUME_TOKEN);
  expect.soft(sent, "cookie del borrador").not.toContain("cookie-borrador-inventada");
  expect.soft(sent, "cookie del dispositivo").not.toContain("cookie-dispositivo-inventada");
  expect.soft(sent, "parámetro de la dirección").not.toContain("codigo-inventado");
  expect(sent, "el tiempo del buscador tiene que viajar").toContain("/api/zonas");
  expect.soft(sent, "lo escrito en el buscador").not.toMatch(/Calle.{1,3}Buscada/);
});
