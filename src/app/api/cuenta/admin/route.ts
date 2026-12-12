import { NextResponse } from "next/server";
import { isActiveAdmin } from "@/modules/auth/guards";
import { adminEmailSet, getCurrentUser } from "@/modules/auth/session";

export const dynamic = "force-dynamic";

/**
 * ¿La sesión actual es de un admin vigente? Lo usa el menú de la cuenta para mostrar el acceso al
 * panel. Solo dice sí o no sobre quien lo pregunta; el panel igual se protege en cada pantalla.
 */
export async function GET() {
  const user = await getCurrentUser();
  const admin = user ? isActiveAdmin(user, adminEmailSet()) : false;
  return NextResponse.json({ admin }, { headers: { "Cache-Control": "private, no-store" } });
}
