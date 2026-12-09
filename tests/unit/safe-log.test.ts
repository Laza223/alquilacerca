/**
 * Lo que queda escrito en los registros del servidor. Usa el `register()` real de
 * `src/instrumentation.ts` y una consola de verdad que escribe a memoria: se revisa el texto que
 * saldría, no la configuración. Todos los datos son inventados.
 */
import { DrizzleQueryError } from "drizzle-orm/errors";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { memoryConsole } from "../memory-console";

const PHONE = "5491123456789";
const LOCAL_PHONE = "11 2345-6789";
const STREET = "Calle Inventada 742";
const POINT = "SRID=4326;POINT(-58.9001 -34.6502)";
const DNI = "30123456";
const EMAIL = "duenio.inventado@example.com";
const TOKEN = "token-inventado-para-los-registros";

const SECRETS = [PHONE, LOCAL_PHONE, STREET, "-58.9001", DNI, EMAIL, TOKEN];

function leaked(text: string) {
  return SECRETS.filter((secret) => text.includes(secret));
}

/** Como lo arma Drizzle cuando Postgres rechaza una consulta. */
function queryError() {
  const cause = Object.assign(
    new Error('duplicate key value violates unique constraint "listings_code_unique"'),
    {
      severity: "ERROR",
      code: "23505",
      constraint: "listings_code_unique",
      detail: `Key (street_text)=(${STREET}) already exists.`,
      where: `unnamed portal parameter $1 = '${LOCAL_PHONE}'`,
      hint: `"${POINT}" <-- parse error`,
    },
  );
  return new DrizzleQueryError(
    'insert into "listings" values ($1, $2, $3, $4)',
    [LOCAL_PHONE, STREET, POINT, DNI],
    cause,
  );
}

const memory = memoryConsole();

beforeAll(async () => {
  await memory.register("production");
});

beforeEach(() => memory.clear());

afterAll(() => memory.restore());

describe("errores de la base en los registros", () => {
  it.each([
    ["uno que atrapamos", (e: Error) => console.error("[alertas] no se pudo mandar", e)],
    ["uno que registra Next.js", (e: Error) => console.error(" ⨯", e)],
    ["uno suelto", (e: Error) => console.error(e)],
    ["como aviso", (e: Error) => console.warn(e)],
    ["con el mensaje solo", (e: Error) => console.error(e.message, "Sin indexar.")],
    ["convertido en texto", (e: Error) => console.log(`falló: ${e}`)],
    ["adentro de un objeto", (e: Error) => console.error("contexto", { attempt: 1, error: e })],
    ["envuelto en otro error", (e: Error) => console.error(new Error("falló", { cause: e }))],
    ["varios juntos", (e: Error) => console.error(new AggregateError([e], "fallaron"))],
  ])("%s no deja lo que se escribió", (_case, write) => {
    write(queryError());
    expect(memory.text()).toContain("params: [redacted]");
    expect(leaked(memory.text())).toEqual([]);
  });

  it("deja lo necesario para arreglarlo", () => {
    console.error("No se pudo guardar el aviso", queryError());
    const text = memory.text();
    expect(text).toContain("No se pudo guardar el aviso");
    expect(text).toContain('Failed query: insert into "listings"');
    expect(text).toContain("duplicate key value violates unique constraint");
    expect(text).toContain("23505");
    expect(text).toContain("listings_code_unique");
    expect(text).toMatch(/\n\s+at .*safe-log\.test\.ts:\d+:\d+/);
  });

  it("conserva el identificador que Next.js muestra en la pantalla de error", () => {
    console.error(Object.assign(queryError(), { digest: "388047620" }));
    expect(memory.text()).toContain("388047620");
  });

  it("no cambia el error original, que el sitio puede seguir usando", () => {
    const error = queryError();
    console.error(error);
    expect(error.message).toContain(STREET);
    expect(error.cause).toHaveProperty("detail");
  });

  it("tapa el valor que Postgres repite en el mensaje", () => {
    const error = Object.assign(new Error(`malformed array literal: "${STREET}"`), {
      severity: "ERROR",
      code: "22P02",
    });
    console.error(error);
    expect(memory.text()).toContain("malformed array literal");
    expect(leaked(memory.text())).toEqual([]);
  });

  it("no se traba con un error que se contiene a sí mismo", () => {
    const error = queryError();
    error.cause = error;
    console.error(error);
    expect(memory.text()).toContain("Failed query");
    expect(leaked(memory.text())).toEqual([]);
  });
});

describe("todo lo demás que se escribe", () => {
  it("tapa emails y enlaces con token, como en un email mostrado por consola", () => {
    console.info(`[email draft_resume] para ${EMAIL}: Seguí\nhttps://x.test/a/${TOKEN}`);
    expect(memory.text()).toContain("[email draft_resume] para [email]");
    expect(memory.text()).toContain("/a/[token]");
    expect(leaked(memory.text())).toEqual([]);
  });

  it("tapa los campos privados de un objeto y deja el resto", () => {
    console.error("falló", {
      orderId: "orden-123",
      to: EMAIL,
      streetText: STREET,
      whatsappE164: LOCAL_PHONE,
      dni: Number(DNI),
      exactPoint: POINT,
    });
    expect(memory.text()).toContain("orden-123");
    expect(leaked(memory.text())).toEqual([]);
  });

  it("tapa claves de acceso y ubicación aunque el nombre del campo sea más largo", () => {
    const hidden = "valor-inventado-que-no-va";
    console.error({
      accessToken: hidden,
      refresh_token: hidden,
      client_secret: hidden,
      apiKey: hidden,
      otp: hidden,
      latitude: hidden,
      exactLocation: hidden,
      hint: hidden,
    });
    expect(memory.text()).toContain("[redacted]");
    expect(memory.text()).not.toContain(hidden);
  });

  it("tapa credenciales escritas adentro de un texto", () => {
    console.error("Authorization: Bearer APP_USR-clave-inventada");
    console.error("no conecta a postgres://usuario:clave-inventada@db.test:5432/base");
    expect(memory.text()).toContain("Bearer [redacted]");
    expect(memory.text()).toContain("db.test:5432/base");
    expect(memory.text()).not.toContain("APP_USR");
    expect(memory.text()).not.toContain("clave-inventada");
  });

  // Better Auth, por ejemplo, anota la dirección de retorno que le manden, del largo que sea.
  it("no se traba con un texto enorme, que cualquiera puede provocar desde afuera", () => {
    const started = performance.now();
    console.warn(`Invalid callbackURL: ${"invalid input syntax for ".repeat(12_000)}`);
    console.warn('[title="'.repeat(16_000));
    console.warn(new Error("://a:".repeat(60_000)));
    expect(performance.now() - started).toBeLessThan(2_000);
    expect(memory.text()).toContain("[…cortado]");
    expect(memory.text().length).toBeLessThan(100_000);
  });

  it("al cortar un texto largo no deja un email partido", () => {
    console.error(`${"x ".repeat(9_995)}${EMAIL}`);
    expect(memory.text()).toContain("[…cortado]");
    expect(memory.text()).not.toContain("duenio");
  });

  it("un error sin mensaje de texto no se pierde entero", () => {
    console.error(Object.assign(new Error("x"), { message: undefined, code: "E_INVENTADO" }));
    expect(memory.text()).toContain("E_INVENTADO");
  });

  it("de un error ajeno no copia las propiedades que no conoce", () => {
    console.error(
      Object.assign(new TypeError("Invalid URL"), {
        code: "ERR_INVALID_URL",
        input: STREET,
        response: { data: DNI },
      }),
    );
    expect(memory.text()).toContain("ERR_INVALID_URL");
    expect(leaked(memory.text())).toEqual([]);
  });

  it("si no puede limpiar algo, no lo escribe", () => {
    const broken = {
      get streetName(): string {
        throw new Error("no");
      },
      note: STREET,
    };
    console.error(broken);
    expect(leaked(memory.text())).toEqual([]);
  });
});

describe("en desarrollo", () => {
  it("la consola queda como está, para leer los emails de prueba", async () => {
    memory.restore();
    const local = memoryConsole();
    await local.register("development");
    console.info(`para ${EMAIL}: https://x.test/a/${TOKEN}`);
    expect(local.text()).toContain(TOKEN);
    local.restore();
  });
});
