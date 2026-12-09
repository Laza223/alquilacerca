/**
 * Errores de verdad de Postgres y Drizzle, escritos en los registros. Cubre lo que un error
 * inventado puede no tener: `detail`, `where` y el valor repetido en el mensaje.
 */
import { sql } from "drizzle-orm";
import { inspect } from "node:util";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { memoryConsole } from "../memory-console";
import { testDb } from "./helpers";

const PHONE = "11 2345-6789";
const STREET = "Calle Inventada 742";

const db = testDb();
const memory = memoryConsole();

/** Corre `statement` contra una tabla descartable y devuelve el error que provoca. */
async function failureOf(statement: ReturnType<typeof sql>): Promise<unknown> {
  return db
    .transaction(async (tx) => {
      await tx.execute(
        sql`create temporary table log_probe (phone text unique, street text, n integer not null) on commit drop`,
      );
      await tx.execute(sql`insert into log_probe values (${PHONE}, ${STREET}, 1)`);
      await tx.execute(statement);
    })
    .then(
      () => {
        throw new Error("la consulta tenía que fallar");
      },
      (error: unknown) => error,
    );
}

beforeAll(async () => {
  await memory.register("production");
});

beforeEach(() => memory.clear());

afterAll(async () => {
  memory.restore();
  await db.$client.end();
});

describe("errores reales de la base en los registros", () => {
  it.each([
    ["una clave repetida", sql`insert into log_probe values (${PHONE}, ${STREET}, 2)`, "23505"],
    ["un dato que falta", sql`insert into log_probe values ('otro', ${STREET}, null)`, "23502"],
    ["un valor ilegible", sql`select ${STREET}::integer`, "22P02"],
    ["una lista ilegible", sql`select ${STREET}::text[]`, "22P02"],
  ])("%s no deja el teléfono ni la calle", async (_case, statement, code) => {
    const error = await failureOf(statement);
    // Sin limpiar, el error sí los trae: si no, esta prueba no estaría probando nada.
    expect(inspect(error)).toContain(STREET);

    console.error("falló", error);

    expect(memory.text()).toContain("Failed query");
    expect(memory.text()).toContain(code);
    expect(memory.text()).not.toContain(PHONE);
    expect(memory.text()).not.toContain(STREET);
  });
});
