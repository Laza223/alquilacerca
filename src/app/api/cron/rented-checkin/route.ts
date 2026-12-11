import { NextResponse } from "next/server";
import { sendDueRentedCheckins } from "@/modules/listings/checkin";
import { notificationDeps } from "@/modules/notifications/deps";
import { isCronRequest } from "../_auth";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Tarea programada `rented-checkin`: "¿Ya lo alquilaste?" cada `rented_checkin_days` días. */
export async function GET(request: Request) {
  if (!isCronRequest(request))
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const result = await sendDueRentedCheckins(notificationDeps());
  return NextResponse.json(result);
}
