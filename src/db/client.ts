import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { serverEnv } from "@/lib/env";
import * as schema from "./schema";

export type Database = ReturnType<typeof createDb>;

/** Una transacción abierta con `db.transaction(...)`. */
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

/** La base o una transacción: para funciones que pueden correr dentro de una. */
export type Executor = Database | Transaction;

export function createDb(connectionString: string) {
  const pool = new Pool({ connectionString, max: 5 });
  return drizzle({ client: pool, schema });
}

const globalForDb = globalThis as unknown as { __alquilacercaDb?: Database };

/** Conexión única por proceso (en desarrollo sobrevive a las recargas). */
export function getDb(): Database {
  if (!globalForDb.__alquilacercaDb) {
    globalForDb.__alquilacercaDb = createDb(serverEnv().DATABASE_URL);
  }
  return globalForDb.__alquilacercaDb;
}
