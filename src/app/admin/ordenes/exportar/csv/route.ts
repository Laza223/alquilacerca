import { z } from "zod";
import { getDb } from "@/db/client";
import { dniKeys } from "@/modules/auth/profile";
import { adminEmailSet } from "@/modules/auth/session";
import { exportOrdersCsv } from "@/modules/payments/export";
import { getAdminForRoute } from "../../../_lib/guard";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Un año como máximo por archivo: alcanza para facturar y evita descargas enormes. */
const MAX_RANGE_DAYS = 366;

const day = z.iso.date();
const exportSchema = z
  .object({
    desde: day,
    hasta: day,
    sinFacturar: z.literal("1").optional(),
  })
  .refine((data) => data.hasta >= data.desde, "La fecha final va después de la inicial.")
  .refine(
    (data) => (Date.parse(data.hasta) - Date.parse(data.desde)) / DAY_MS <= MAX_RANGE_DAYS,
    "Elegí un rango de un año como máximo.",
  );

/** Mediodía en Buenos Aires de un día "AAAA-MM-DD": cae siempre dentro de ese día. */
function middayBuenosAires(value: string): Date {
  return new Date(`${value}T12:00:00-03:00`);
}

/**
 * Exportación de órdenes (P-77). Es un `POST`: un enlace `GET` lo podría precargar el navegador y
 * dejaría DNI descifrados y registros que nadie pidió. Responde 404 a quien no es admin, como
 * las páginas, y rechaza pedidos que vienen de otro sitio.
 */
export async function POST(request: Request) {
  const admin = await getAdminForRoute();
  if (!admin) return new Response("No encontrado", { status: 404 });
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return new Response("Prohibido", { status: 403 });

  const form = await request.formData();
  const parsed = exportSchema.safeParse({
    desde: form.get("desde"),
    hasta: form.get("hasta"),
    sinFacturar: form.get("sinFacturar") ?? undefined,
  });
  if (!parsed.success) {
    return new Response(parsed.error.issues[0]?.message ?? "Revisá las fechas.", {
      status: 400,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }
  const result = await exportOrdersCsv(
    { db: getDb(), adminEmails: [...adminEmailSet()] },
    admin,
    {
      from: middayBuenosAires(parsed.data.desde),
      to: middayBuenosAires(parsed.data.hasta),
      onlyUninvoiced: parsed.data.sinFacturar === "1",
    },
    dniKeys(),
  );
  return new Response(result.csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${result.filename}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
