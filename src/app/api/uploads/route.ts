import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db/client";
import { clientIpFrom } from "@/modules/auth/otp-guard";
import { findCurrentListing } from "@/modules/listings/drafts";
import { StorageNotConfiguredError } from "@/modules/media/storage";
import { requestUpload } from "@/modules/media/uploads";
import { readViewer } from "@/app/publicar/_lib/context";
import { uploadDeps } from "./_deps";

export const dynamic = "force-dynamic";

/** Permiso de subida de una foto del borrador de quien pregunta (ver `requestUpload`). */
export async function POST(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null);
  const { viewer } = await readViewer();
  const listing = await findCurrentListing(getDb(), viewer);
  if (!listing) {
    return NextResponse.json({ message: "No encontramos tu aviso." }, { status: 404 });
  }
  try {
    const result = await requestUpload(uploadDeps(), listing, body, {
      ip: clientIpFrom(request.headers),
    });
    if (!result.ok) {
      return NextResponse.json(
        { code: result.code, message: result.message },
        { status: result.status },
      );
    }
    return NextResponse.json({ photoId: result.photoId, upload: result.upload });
  } catch (error) {
    if (error instanceof StorageNotConfiguredError) {
      return NextResponse.json(
        { code: "storage", message: "Todavía no se pueden subir fotos. Probá más tarde." },
        { status: 503 },
      );
    }
    throw error;
  }
}
