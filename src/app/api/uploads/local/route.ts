import { getStorage } from "@/modules/media/storage";
import type { LocalStorage } from "@/modules/media/storage-local";

export const dynamic = "force-dynamic";

/**
 * Recibe las subidas del almacenamiento local (desarrollo y pruebas, sin Cloudflare).
 * Con R2 configurado, o en producción, no existe.
 */
export async function PUT(request: Request) {
  if (process.env.VERCEL_ENV === "production") return new Response(null, { status: 404 });
  const storage = getStorage();
  if (storage.kind !== "local") return new Response(null, { status: 404 });
  const result = await (storage as LocalStorage).acceptUpload(request);
  return new Response(result.error ?? null, { status: result.status });
}
