/** Suma una visita a la ficha. Los programas automáticos no cuentan. */
import { getDb } from "@/db/client";
import { parseCodeInput } from "@/modules/listings/filters";
import { recordListingView } from "@/modules/listings/stats";

export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const code = parseCodeInput((await params).code);
  if (code === null) return new Response(null, { status: 404 });
  await recordListingView(getDb(), code, {
    userAgent: request.headers.get("user-agent"),
    purpose: request.headers.get("sec-purpose") ?? request.headers.get("purpose"),
  });
  return new Response(null, { status: 204 });
}
