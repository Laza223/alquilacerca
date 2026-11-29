import { NextResponse } from "next/server";
import { sendAlerts } from "@/modules/alerts/delivery";
import { notificationDeps } from "@/modules/notifications/deps";
import { isCronRequest } from "../_auth";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Tarea programada `send-alerts`: alertas con frecuencia `instant` (ver `sendAlerts`). */
export async function GET(request: Request) {
  if (!isCronRequest(request))
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const result = await sendAlerts(notificationDeps(), "instant");
  return NextResponse.json(result);
}
