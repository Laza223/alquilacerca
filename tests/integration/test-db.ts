import { folderDatabaseUrl } from "../support/folder";

/** Base de las pruebas de integración: nunca la de desarrollo. */
export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL ?? folderDatabaseUrl("test");

if (!/_test(\?|$)/.test(new URL(TEST_DATABASE_URL).pathname + new URL(TEST_DATABASE_URL).search)) {
  throw new Error(
    "Las pruebas de integración solo corren contra una base cuyo nombre termina en _test",
  );
}
