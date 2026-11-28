/** Buscador de localidades y barrios (tolera acentos y errores de tipeo). */
import { z } from "zod";
import { catalogZones } from "@/modules/geo/cached";

const querySchema = z.string().trim().min(2).max(60);

export async function GET(request: Request) {
  const parsed = querySchema.safeParse(new URL(request.url).searchParams.get("q") ?? "");
  if (!parsed.success) return Response.json([]);
  const suggestions = await catalogZones.search(parsed.data);
  return Response.json(suggestions, {
    headers: { "Cache-Control": "public, max-age=300, s-maxage=600" },
  });
}
