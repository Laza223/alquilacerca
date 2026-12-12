import { createHash } from "node:crypto";
import { realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Nombre de la base de pruebas de esta carpeta de trabajo. Todos los worktrees comparten el mismo
 * Postgres y cada corrida vacía su base: con una sola, dos corridas a la vez se borran las tablas.
 */
function folderDatabaseName() {
  const root = realpathSync.native(fileURLToPath(new URL("../..", import.meta.url)));
  // En Windows la misma carpeta puede llegar escrita con otras mayúsculas.
  const key = process.platform === "win32" ? root.toLowerCase() : root;
  const hash = createHash("sha256").update(key).digest("hex").slice(0, 8);
  // Postgres corta los nombres en 63 caracteres: el recorte va acá para no perder el `_test`.
  const folder = path
    .basename(key)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .slice(0, 30);
  return `alquilacerca_${folder}_${hash}_test`;
}

/** Base de las pruebas de integración: nunca la de desarrollo. */
export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  `postgres://postgres:postgres@localhost:54329/${folderDatabaseName()}`;

if (!/_test(\?|$)/.test(new URL(TEST_DATABASE_URL).pathname + new URL(TEST_DATABASE_URL).search)) {
  throw new Error(
    "Las pruebas de integración solo corren contra una base cuyo nombre termina en _test",
  );
}
