import "server-only";
import { unstable_cache } from "next/cache";
import { getDb } from "@/db/client";
import { listActiveLocalities, type ActiveLocality } from "@/modules/geo";

/**
 * Localidades activas en caché por una hora (cambian solo desde admin).
 * Si la base no responde, el pie se muestra igual, sin la lista.
 */
const cached = unstable_cache(async () => listActiveLocalities(getDb()), ["active-localities"], {
  revalidate: 3600,
  tags: ["localities"],
});

export async function getActiveLocalities(): Promise<ActiveLocality[]> {
  try {
    return await cached();
  } catch (error) {
    console.error("No se pudieron leer las localidades activas", error);
    return [];
  }
}
