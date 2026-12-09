/**
 * Lo que Sentry manda desde el servidor. Usa el `register()` real de `src/instrumentation.ts` y el
 * SDK instalado, contra un receptor local que hace de Sentry: se revisa lo que sale por la red, no
 * la configuración. Todos los datos son inventados.
 */
import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { gunzipSync } from "node:zlib";
import type * as SentryModule from "@sentry/nextjs";
import { DrizzleQueryError } from "drizzle-orm/errors";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const TOKEN = "enlace-inventado-de-un-solo-toque-para-las-pruebas";
const RESUME_TOKEN = "enlace-inventado-para-retomar-el-borrador-de-prueba";
const DNI = "30123456";
const PHONE = "5491123456789";
const EMAIL = "duenio.inventado@example.com";
const STREET = "Calle Inventada 742";
const DRAFT_COOKIE = "cookie-borrador-inventada";
const DEVICE_COOKIE = "cookie-dispositivo-inventada";
const SESSION_COOKIE = "cookie-sesion-inventada";
const QUERY_SECRET = "codigo-de-google-inventado";
// Texto libre de un buscador: ningún filtro lo reconoce, solo sacar la consulta entera.
const SEARCH = "Calle+Buscada+123";
const BODY_MARK = "cuerpo-del-pedido-inventado";

const SECRETS = {
  "token de un toque": TOKEN,
  "token para retomar": RESUME_TOKEN,
  DNI,
  teléfono: PHONE,
  email: EMAIL,
  calle: STREET,
  "cookie del borrador": DRAFT_COOKIE,
  "cookie del dispositivo": DEVICE_COOKIE,
  "cookie de sesión": SESSION_COOKIE,
  "parámetro de la dirección": QUERY_SECRET,
  "lo escrito en un buscador": SEARCH,
  "el cuerpo del pedido": BODY_MARK,
};

const envelopes: string[] = [];
let sink: Server;
let app: Server;
let appUrl: string;
let Sentry: typeof SentryModule;

async function readBody(request: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

/** Así leen el cuerpo los frameworks, y es la única forma en que el SDK llega a copiarlo. */
function readLikeAFramework(request: IncomingMessage): Promise<void> {
  return new Promise((resolve) => {
    request.on("data", () => undefined);
    request.on("end", () => resolve());
  });
}

function listen(server: Server): Promise<number> {
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve((server.address() as AddressInfo).port));
  });
}

beforeAll(async () => {
  sink = createServer(async (request, response) => {
    const body = await readBody(request);
    const zipped = request.headers["content-encoding"] === "gzip";
    envelopes.push((zipped ? gunzipSync(body) : body).toString("utf8"));
    response.end("{}");
  });
  const sinkPort = await listen(sink);

  vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", `http://clave@127.0.0.1:${sinkPort}/1`);
  vi.stubEnv("NEXT_RUNTIME", "nodejs");
  const instrumentation = await import("@/instrumentation");
  await instrumentation.register();
  Sentry = await import("@sentry/nextjs");

  // Hace de ruta del sitio: lee el cuerpo, como una acción, y después falla.
  app = createServer(async (request, response) => {
    await readLikeAFramework(request);
    // Un DNI o una calle sueltos no los reconoce el filtro: la consola no tiene que viajar.
    console.error("No se pudo guardar", DNI, STREET);
    Sentry.addBreadcrumb({
      category: "fetch",
      message: `GET /publicar/retomar/${RESUME_TOKEN}`,
      data: { url: `https://alquilacerca.test/a/${TOKEN}` },
    });
    Sentry.captureException(
      new DrizzleQueryError(
        "insert into user_profiles values ($1, $2, $3)",
        [DNI, PHONE, STREET],
        new Error(`invalid input syntax for type uuid: "${EMAIL}"`),
      ),
    );
    Sentry.captureException(
      new Error(`Falló https://wa.me/${PHONE}?text=hola en /ingresar?volver=%2Fa%2F${TOKEN}`),
    );
    instrumentation.onRequestError(
      new Error("Falló la ruta"),
      {
        path: `/a/${TOKEN}?code=${QUERY_SECRET}`,
        method: "POST",
        headers: { cookie: `ac_draft=${DRAFT_COOKIE}; ac_device=${DEVICE_COOKIE}` },
      },
      { routerKind: "App Router", routePath: "/a/[token]", routeType: "action" },
    );
    response.end("ok");
  });
  appUrl = `http://127.0.0.1:${await listen(app)}`;

  // Sin esto el SDK también instrumenta este pedido de la prueba y pisa la traza de abajo.
  const response = await Sentry.suppressTracing(() =>
    fetch(`${appUrl}/a/${TOKEN}?code=${QUERY_SECRET}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: [
          `ac_draft=${DRAFT_COOKIE}`,
          `ac_device=${DEVICE_COOKIE}`,
          `better-auth.session_token=${SESSION_COOKIE}`,
        ].join("; "),
        referer: `https://alquilacerca.test/publicar/retomar/${RESUME_TOKEN}`,
      },
      body: JSON.stringify({
        dni: DNI,
        whatsapp: PHONE,
        email: EMAIL,
        street: STREET,
        note: BODY_MARK,
      }),
    }),
  );
  await response.text();

  // Next.js arma sus propios tiempos de cada pedido; acá se crea uno igual, ya muestreado.
  Sentry.continueTrace(
    { sentryTrace: "45645645645645645645645645645645-4564564564564564-1", baggage: undefined },
    () =>
      Sentry.startSpan(
        {
          name: `GET /a/${TOKEN}`,
          op: "http.server",
          forceTransaction: true,
          attributes: {
            "url.full": `https://alquilacerca.test/publicar/retomar/${RESUME_TOKEN}`,
            // Next.js anota acá la dirección con su consulta entera.
            "http.target": `/api/zonas?q=${SEARCH}`,
            "url.query": `q=${SEARCH}`,
          },
        },
        () => undefined,
      ),
  );
  await Sentry.flush(5_000);
}, 30_000);

afterAll(async () => {
  await Sentry.close(2_000);
  vi.unstubAllEnvs();
  app.close();
  sink.close();
});

const sent = () => envelopes.join("\n");

describe("Sentry en el servidor", () => {
  it("manda los errores y los tiempos (si no, las pruebas de abajo no prueban nada)", () => {
    expect(sent()).toContain("Falló la ruta");
    expect(sent()).toContain("Failed query");
    expect(sent()).toMatch(/"type":"span"/);
  });

  it.each(Object.entries(SECRETS))("no manda %s", (_name, secret) => {
    expect(sent()).not.toContain(secret);
  });

  it("no adjunta cuerpo, cookies ni cabeceras del pedido", () => {
    const events = sent()
      .split("\n")
      .filter((line) => line.includes('"exception"'))
      .map((line) => JSON.parse(line) as { request?: Record<string, unknown> });
    expect(events.length).toBeGreaterThan(0);
    for (const event of events) {
      expect(event.request?.data).toBeUndefined();
      expect(event.request?.cookies).toBeUndefined();
      expect(event.request?.headers ?? {}).toEqual({});
    }
  });
});
