/**
 * El filtro de lo que sale hacia PostHog y Sentry. Todos los datos son inventados.
 */
import { describe, expect, it } from "vitest";
import { posthogPrivacyOptions } from "@/components/tracking/posthog-client";
import { redactDeep, redactText } from "@/lib/redact";

const TOKEN = "enlace-inventado-de-un-solo-toque-para-las-pruebas";

describe("redactText", () => {
  it.each([
    [`/a/${TOKEN}`, "/a/[token]"],
    [`https://alquilacerca.test/a/${TOKEN}?x=1`, "https://alquilacerca.test/a/[token]?x=1"],
    [`/publicar/retomar/${TOKEN}`, "/publicar/retomar/[token]"],
    [
      `/ingresar?volver=%2Fpublicar%2Fretomar%2F${TOKEN}`,
      "/ingresar?volver=%2Fpublicar%2Fretomar%2F[token]",
    ],
    [`/ingresar?volver=%252Fa%252F${TOKEN}`, "/ingresar?volver=%252Fa%252F[token]"],
    ["https://wa.me/5491123456789?text=hola%20Juan", "https://wa.me/[phone]"],
    ["https://wa.me/+5491123456789", "https://wa.me/[phone]"],
    [
      "https://api.whatsapp.com/send?phone=1123456789&x=1",
      "https://api.whatsapp.com/send?phone=[redacted]&x=1",
    ],
    ["escribile al +5491123456789.", "escribile al [phone]."],
    ["tel +54 9 11 2345-6789", "tel [phone]"],
    ["tel +54 11 23456789", "tel [phone]"],
    // Sentry anota lo tocado con sus etiquetas, y la del menú de cuenta lleva el nombre.
    [
      'header > button.h-11[type="button"][aria-label="Tu cuenta: Ana Inventada"]',
      'header > button.h-11[type="button"][aria-label]',
    ],
    ['img[alt="Foto de Ana"][title="Ana"]', "img[alt][title]"],
    [
      'value "30123456789" is out of range for type integer',
      'value "[redacted]" is out of range for type integer',
    ],
    [
      'date/time field value out of range: "30123456"',
      'date/time field value out of range: "[redacted]"',
    ],
    ["para duenio.inventado+1@example.com.ar", "para [email]"],
    ["?mail=duenio%40example.com", "?mail=[email]"],
    // Con tilde, ñ o apóstrofo se tapa entera, esté la letra antes o después de la arroba.
    ["para muñoz@example.com", "para [email]"],
    ["josé.pérez@example.com.ar", "[email]"],
    ["josé@example.com", "[email]"],
    ["o'brien@example.com", "[email]"],
    ["ana@pañalera.com.ar", "[email]"],
    // Una etiqueta cortada, sin cierre, también se tapa.
    ['button[aria-label="Tu cuenta: Ana Inven', "button[aria-label]"],
    [
      "/api/auth/callback/google?state=abc&code=xyz",
      "/api/auth/callback/google?state=[redacted]&code=[redacted]",
    ],
    ["code=xyz", "code=[redacted]"],
    [
      'invalid input syntax for type uuid: "30123456"',
      'invalid input syntax for type uuid: "[redacted]"',
    ],
    [
      "Failed query: select * from x where a = $1\nparams: 30123456,Calle Inventada 742",
      "Failed query: select * from x where a = $1\nparams: [redacted]",
    ],
  ])("limpia %s", (input, expected) => {
    expect(redactText(input)).toBe(expected);
  });

  it.each([
    "/a/[token]",
    "/publicar/retomar/[token]",
    "/publicar/tus-datos",
    "/propiedad/depto-2-ambientes-lujan-1234",
    "/buscar?localidad=lujan&aviso=1234",
    "node_modules/.pnpm/@sentry+core@11.20.0/node_modules/@sentry/core",
    "19.3.0-canary-278794d7-20261002",
    "https://alquilacerca.test/logo@2x.png",
    // Identificadores que se parecen a un teléfono: romperlos mezcla visitas distintas.
    "01a25749-2353-7e72-a84f-549123456789",
    "5491234567890abcdef1234567890abc",
    "params: 3",
  ])("deja igual %s", (input) => {
    expect(redactText(input)).toBe(input);
  });

  it("no se traba con un texto largo", () => {
    const started = performance.now();
    for (const part of ["a", "a.", "1", "%2F", "a@", "ñ", "ñ'@"]) redactText(part.repeat(40_000));
    expect(performance.now() - started).toBeLessThan(2_000);
  });

  // El comienzo de una regla repetido sin su final: si se recorre el resto cada vez, son segundos.
  it.each(["invalid input syntax for ", '[title="'])("no se traba con %s repetido", (part) => {
    const text = part.repeat(Math.ceil(200_000 / part.length));
    const started = performance.now();
    redactText(text);
    expect(performance.now() - started).toBeLessThan(1_000);
  });
});

describe("redactDeep sin consultas (lo que va a Sentry)", () => {
  it.each([
    ["/api/zonas?q=Calle+Inventada+742", "/api/zonas"],
    ["GET /api/zonas?q=Calle+Inventada+742", "GET /api/zonas"],
    ["https://alquilacerca.test/buscar?q=Calle Inventada", "https://alquilacerca.test/buscar"],
  ])("corta la consulta de %s", (input, expected) => {
    expect(redactDeep({ value: input }, { dropQueries: true })).toEqual({ value: expected });
  });

  it("saca la consulta que viaja suelta y deja lo que no es una dirección", () => {
    const span = {
      "url.query": "q=Calle+Inventada+742",
      "http.query": "q=x",
      query_string: "q=x",
      "db.query.text": "select 1",
      context_line: "const a = flag ? one : two;",
    };
    expect(redactDeep(span, { dropQueries: true })).toEqual({
      "db.query.text": "select 1",
      context_line: "const a = flag ? one : two;",
    });
  });

  it("sin pedirlo, la consulta queda (PostHog mide los filtros usados)", () => {
    expect(redactDeep("/buscar?localidad=lujan")).toBe("/buscar?localidad=lujan");
  });
});

describe("redactDeep", () => {
  it("limpia valores y claves en cualquier nivel, sin tocar el original", () => {
    const when = new Date();
    const original = { list: [{ [`/a/${TOKEN}`]: "x@example.com" }], when, count: 3 };
    expect(redactDeep(original)).toEqual({
      list: [{ "/a/[token]": "[email]" }],
      when,
      count: 3,
    });
    expect(original.list[0]).toEqual({ [`/a/${TOKEN}`]: "x@example.com" });
  });

  it("aguanta referencias circulares", () => {
    const node: { url: string; self?: unknown } = { url: `/a/${TOKEN}` };
    node.self = node;
    const copy = redactDeep(node);
    expect(copy.url).toBe("/a/[token]");
    expect(copy.self).toBe(copy);
  });
});

describe("opciones de PostHog", () => {
  it("no junta nada por su cuenta", () => {
    expect(posthogPrivacyOptions).toMatchObject({
      autocapture: false,
      capture_dead_clicks: false,
      capture_heatmaps: false,
      capture_exceptions: false,
      disable_session_recording: true,
      advanced_disable_flags: true,
    });
  });

  it("limpia las direcciones en todas las partes de un evento", () => {
    const url = `https://alquilacerca.test/a/${TOKEN}`;
    const sent = posthogPrivacyOptions.before_send({
      uuid: "01a25749-2353-7e72-a84f-0656d13bc68b",
      event: "$pageleave",
      properties: { $current_url: url, $referrer: url, $prev_pageview_pathname: `/a/${TOKEN}` },
      $set_once: { $initial_current_url: url },
    });
    expect(JSON.stringify(sent)).not.toContain(TOKEN);
    expect(sent?.event).toBe("$pageleave");
  });
});
