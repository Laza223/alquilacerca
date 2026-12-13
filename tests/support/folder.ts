/**
 * Todos los worktrees comparten la misma máquina y el mismo Postgres: cada carpeta de trabajo usa
 * sus propias bases de prueba y sus propios puertos, sacados de su ruta.
 */
import { createHash } from "node:crypto";
import { realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = realpathSync.native(fileURLToPath(new URL("../..", import.meta.url)));
// En Windows la misma carpeta puede llegar escrita con otras mayúsculas.
const key = process.platform === "win32" ? root.toLowerCase() : root;
const hash = createHash("sha256").update(key).digest("hex").slice(0, 8);

/** Dirección de la base de esta carpeta para un tipo de pruebas, en el Postgres local. */
export function folderDatabaseUrl(kind: "test" | "e2e") {
  // Postgres corta los nombres en 63 caracteres: el recorte va acá para no perder el final.
  const folder = path
    .basename(key)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .slice(0, 30);
  return `postgres://postgres:postgres@localhost:54329/alquilacerca_${folder}_${hash}_${kind}`;
}

/** Puerto fijo de esta carpeta, entre `base` y `base + 999`. */
export function folderPort(base: number) {
  return base + (parseInt(hash, 16) % 1000);
}
