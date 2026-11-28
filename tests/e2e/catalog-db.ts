import { Client } from "pg";

/** Consultas directas a la base de las pruebas de punta a punta (la misma que usa el sitio). */
export async function query<T>(text: string, values: unknown[] = []): Promise<T[]> {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    return (await client.query(text, values)).rows as T[];
  } finally {
    await client.end();
  }
}

const VISIBLE = "l.status = 'active' and l.expires_at > now() and l.deleted_at is null";

export async function visibleCodes(localitySlug?: string): Promise<number[]> {
  const rows = await query<{ code: string }>(
    `select l.code from listings l join localities lo on lo.id = l.locality_id
     where ${VISIBLE} ${localitySlug ? "and lo.slug = $1" : ""} order by l.code`,
    localitySlug ? [localitySlug] : [],
  );
  return rows.map((r) => Number(r.code));
}

/** Un aviso que sigue `active` pero con la vigencia vencida. */
export async function expiredActiveCode(): Promise<number> {
  const [row] = await query<{ code: string }>(
    "select code from listings where status = 'active' and expires_at < now() and deleted_at is null limit 1",
  );
  return Number(row!.code);
}

export async function rentedRecentCode(): Promise<number> {
  const [row] = await query<{ code: string }>(
    "select code from listings where status = 'rented' and rented_at > now() - interval '30 days' limit 1",
  );
  return Number(row!.code);
}
