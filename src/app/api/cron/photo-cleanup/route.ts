import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { cleanupPhotos } from "@/modules/media/cleanup";
import { getStorage } from "@/modules/media/storage";
import { isCronRequest } from "../_auth";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Diaria: fotos que nunca se confirmaron y archivos de avisos eliminados. */
export async function GET(request: Request) {
  if (!isCronRequest(request)) return new NextResponse(null, { status: 401 });
  const result = await cleanupPhotos({ db: getDb(), storage: getStorage() });
  return NextResponse.json(result);
}
