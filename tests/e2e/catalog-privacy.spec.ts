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
