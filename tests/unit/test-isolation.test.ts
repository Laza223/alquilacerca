import { describe, expect, it } from "vitest";
import { assertDisposableDatabase } from "../support/database";
import { folderDatabaseUrl, folderPort } from "../support/folder";

const local = "postgres://postgres:postgres@localhost:54329";

describe("aislamiento de las pruebas por carpeta de trabajo", () => {
  it("da una base distinta a cada tipo de pruebas, que se puede vaciar", () => {
    expect(folderDatabaseUrl("e2e")).not.toBe(folderDatabaseUrl("test"));
    expect(() => assertDisposableDatabase(folderDatabaseUrl("e2e"))).not.toThrow();
    expect(() => assertDisposableDatabase(folderDatabaseUrl("test"))).not.toThrow();
  });

  it("no deja vaciar la base de desarrollo ni una base remota", () => {
    expect(() => assertDisposableDatabase(`${local}/alquilacerca`)).toThrow();
    expect(() =>
      assertDisposableDatabase("postgres://u:p@db.example.com:5432/alquilacerca_e2e"),
    ).toThrow();
  });

  it("deja el puerto dentro de su rango", () => {
    expect(folderPort(41_000)).toBeGreaterThanOrEqual(41_000);
    expect(folderPort(41_000)).toBeLessThan(42_000);
  });
});
