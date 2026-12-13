/**
 * Dónde corren las pruebas de punta a punta. En CI, lo que define el workflow. En local, cada
 * carpeta de trabajo tiene su puerto, su base y su carpeta de compilación, así dos worktrees
 * pueden correrlas a la vez sin pisarse ni tocar la base de desarrollo.
 */
import "../../scripts/load-env";
import { folderDatabaseUrl, folderPort } from "../support/folder";

export const isLocalRun = !process.env.CI;

export const SITE_PORT = Number(process.env.E2E_PORT ?? (isLocalRun ? folderPort(41_000) : 3000));
export const TELEMETRY_PORT = Number(
  process.env.E2E_TELEMETRY_PORT ?? (isLocalRun ? folderPort(42_000) : 4599),
);
export const SITE_URL = `http://localhost:${SITE_PORT}`;

/** Carpeta de Next aparte: deja convivir las pruebas con un `pnpm dev` y no comparten caché. */
export const DIST_DIR = ".next-e2e";

const databaseUrl = process.env.E2E_DATABASE_URL ?? folderDatabaseUrl("e2e");

/** Lo que en local pisa a `.env.local`, tanto en las pruebas como en el sitio que levantan. */
export const localEnv = {
  DATABASE_URL: databaseUrl,
  DATABASE_URL_UNPOOLED: databaseUrl,
  NEXT_PUBLIC_SITE_URL: SITE_URL,
  BETTER_AUTH_URL: SITE_URL,
  E2E_DIST_DIR: DIST_DIR,
};
