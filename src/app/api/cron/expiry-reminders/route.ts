import { NextResponse } from "next/server";
import { sendExpiryReminders } from "@/modules/listings/expiry";
import { notificationDeps } from "@/modules/notifications/deps";
import { isCronRequest } from "../_auth";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Tarea programada `expiry-reminders`: recordatorio unos días antes de vencer. */
export async function GET(request: Request) {
  if (!isCronRequest(request))
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const result = await sendExpiryReminders(notificationDeps());
  return NextResponse.json(result);
}
