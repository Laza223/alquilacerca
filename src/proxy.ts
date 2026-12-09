import { NextResponse, type NextRequest } from "next/server";

/**
 * `/ingest` reenvía a PostHog (next.config.ts). El reenvío copia las cabeceras del navegador y, como
 * la dirección es del propio sitio, ahí vienen las cookies (sesión incluida) y la página de origen
 * completa, que puede tener un token. PostHog no necesita ninguna.
 */
export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  for (const name of ["cookie", "authorization", "referer"]) headers.delete(name);
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: "/ingest/:path*" };
