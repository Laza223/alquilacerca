import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { sendDraftReminders } from "@/modules/listings/draft-emails";
import { deleteStaleDrafts } from "@/modules/media/cleanup";
import { getStorage } from "@/modules/media/storage";
import { notificationDeps } from "@/modules/notifications/deps";
import { isCronRequest } from "../_auth";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Diaria: recordatorios de borradores con dueño y borrado de borradores abandonados. */
export async function GET(request: Request) {
  if (!isCronRequest(request)) return new NextResponse(null, { status: 401 });
  const reminders = await sendDraftReminders(notificationDeps());
  const deleted = await deleteStaleDrafts({ db: getDb(), storage: getStorage() });
  return NextResponse.json({ reminders, deleted });
}
