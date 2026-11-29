/**
 * Criterio 3: la respuesta de la home, de los listados y de las fichas no contiene el teléfono,
 * el DNI, el apellido, el email, la calle ni el punto exacto de ningún aviso de prueba.
 * Se lee el HTML tal como llega, con los datos que Next.js manda al navegador.
 */
import { expect, test } from "@playwright/test";
import { query, rentedRecentCode, visibleCodes } from "./catalog-db";

type Private = { label: string; value: string };

async function privateValues(): Promise<{
  values: Private[];
  points: { code: string; lat: string; lng: string }[];
}> {
  const owners = await query<{
    whatsapp: string;
    last_name: string;
    email: string;
    dni_encrypted: string;
    dni_hash: string;
  }>(
    `select p.whatsapp_e164 as whatsapp, p.last_name, u.email, p.dni_encrypted, p.dni_hash
     from user_profiles p join "user" u on u.id = p.user_id where p.whatsapp_e164 is not null`,
  );
  const values: Private[] = owners
    .flatMap((o) => [
      { label: "teléfono", value: o.whatsapp },
      { label: "teléfono sin +", value: o.whatsapp.replace("+", "") },
      { label: "teléfono local", value: o.whatsapp.slice(-10) },
      { label: "apellido", value: o.last_name },
      { label: "email", value: o.email },
      { label: "DNI cifrado", value: o.dni_encrypted },
      { label: "huella del DNI", value: o.dni_hash },
    ])
    .filter((item) => Boolean(item.value));
  // Los borradores pueden no tener calle ni punto todavía: se comparan solo los datos cargados.
  const listings = await query<{ code: string; street: string | null; lat: number; lng: number }>(
    `select code, street_text as street,
            extensions.st_y(exact_point::extensions.geometry) as lat,
            extensions.st_x(exact_point::extensions.geometry) as lng
     from listings where not show_exact_address and exact_point is not null`,
  );
  for (const l of listings) {
    if (l.street) values.push({ label: `calle del aviso ${l.code}`, value: l.street });
  }
  return {
    values,
    points: listings.map((l) => ({
      code: l.code,
      lat: String(l.lat).slice(0, 9),
      lng: String(l.lng).slice(0, 9),
    })),
  };
}

test("ninguna página pública deja ver datos privados", async ({ request }) => {
  test.setTimeout(180_000);
  const { values, points } = await privateValues();
  expect(values.length).toBeGreaterThan(20);

  const lujan = await visibleCodes("lujan");
  const pages = [
    "/",
    "/buscar",
    "/buenos-aires/lujan",
    "/buenos-aires/lujan/departamentos",
    "/buenos-aires/lujan/centro",
    "/buenos-aires/pilar",
    ...lujan.map((code) => `/propiedad/${code}`),
    `/propiedad/${await rentedRecentCode()}`,
  ];

  for (const path of pages) {
    const response = await request.get(path);
    expect(response.status(), path).toBeLessThan(400);
    const html = await response.text();
    expect(html.length, path).toBeGreaterThan(1000);
    for (const { label, value } of values) {
      expect(html.includes(value), `${path} muestra ${label}`).toBe(false);
    }
    for (const point of points) {
      expect(
        html.includes(point.lat) && html.includes(point.lng),
        `${path} muestra el punto exacto del aviso ${point.code}`,
      ).toBe(false);
    }
  }
});

/**
 * M4, criterio 2: tampoco salen por la carga RSC de la ficha (lo que Next.js manda al navegar
 * sin recargar), por el sitemap ni por las rutas públicas de `/api`.
 */
test("la carga RSC, el sitemap y las rutas /api no dejan ver datos privados", async ({
  request,
}) => {
  test.setTimeout(120_000);
  const { values } = await privateValues();
  const [code] = await visibleCodes("lujan");

  const detail = await request.get(`/propiedad/${code}`);
  const path = new URL(detail.url()).pathname;
  const responses: { name: string; body: string }[] = [];
  const rsc = await request.get(path, { headers: { RSC: "1" } });
  expect(rsc.status()).toBe(200);
  responses.push({ name: `RSC de ${path}`, body: await rsc.text() });

  const sitemapIndex = await request.get("/sitemap.xml");
  responses.push({ name: "sitemap.xml", body: await sitemapIndex.text() });
  for (const loc of (await sitemapIndex.text()).match(/<loc>[^<]+<\/loc>/g) ?? []) {
    const url = new URL(loc.slice(5, -6));
    const child = await request.get(url.pathname);
    responses.push({ name: url.pathname, body: await child.text() });
  }
  for (const route of ["/api/avisos/contar?localidad=lujan", "/api/zonas?q=luj"]) {
    const response = await request.get(route);
    responses.push({ name: route, body: await response.text() });
  }
  const contact = await request.post("/api/contact", {
    data: { code, turnstileToken: "XXXX.DUMMY.TOKEN.XXXX" },
  });
  expect(contact.status()).toBe(401);
  responses.push({ name: "/api/contact sin sesión", body: await contact.text() });

  expect(responses[0]!.body).toContain(`${code}`);
  for (const { name, body } of responses) {
    for (const { label, value } of values) {
      expect(body.includes(value), `${name} muestra ${label}`).toBe(false);
    }
  }
});
