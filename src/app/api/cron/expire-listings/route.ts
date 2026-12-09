import { NextResponse } from "next/server";
import { expireListings } from "@/modules/listings/expiry";
import { notificationDeps } from "@/modules/notifications/deps";
import { isCronRequest } from "../_auth";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Tarea programada `expire-listings`: ordena los avisos vencidos y manda `listing_expired`. */
export async function GET(request: Request) {
  if (!isCronRequest(request))
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const result = await expireListings(notificationDeps());
  return NextResponse.json(result);
}
