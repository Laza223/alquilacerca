import { NextResponse } from "next/server";
import { sendReviewSlaReminders } from "@/modules/moderation/sla";
import { notificationDeps } from "@/modules/notifications/deps";
import { isCronRequest } from "../_auth";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Tarea programada `review-sla`: avisa a admin de casos demorados en la cola de revisión. */
export async function GET(request: Request) {
  if (!isCronRequest(request))
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const result = await sendReviewSlaReminders(notificationDeps());
  return NextResponse.json(result);
}
