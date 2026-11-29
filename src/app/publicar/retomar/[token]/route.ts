import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db/client";
import { getAuth } from "@/modules/auth/auth";
import { DRAFT_COOKIE, resolveResumeToken } from "@/modules/listings/drafts";
import { getSetting } from "@/modules/settings";
import { draftCookieOptions } from "../../_lib/cookies";

export const dynamic = "force-dynamic";

/**
 * Enlace de `draft_resume` y de los recordatorios: abre el borrador en este dispositivo.
 * No inicia sesión: el borrador tiene datos del dueño, así que pide entrar con esa misma cuenta.
 * Abrir el enlace no cambia nada en la base (algunos correos abren los enlaces solos).
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const back = (path: string) => NextResponse.redirect(new URL(path, request.url));
  const db = getDb();
  const target = await resolveResumeToken(db, token);
  if (!target?.ownerId) return back("/publicar?enlace=vencido");

  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) {
    return back(`/ingresar?volver=${encodeURIComponent(`/publicar/retomar/${token}`)}`);
  }
  if (session.user.id !== target.ownerId) return back("/publicar?enlace=otra-cuenta");

  const response = back("/publicar/continuar");
  const days = await getSetting("draft_retention_days", db);
  response.cookies.set(DRAFT_COOKIE, target.listingId, draftCookieOptions(days * 86_400));
  return response;
}
