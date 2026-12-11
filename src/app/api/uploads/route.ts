import { NextResponse, type NextRequest } from "next/server";
import { clientIpFrom } from "@/modules/auth/otp-guard";
import { StorageNotConfiguredError } from "@/modules/media/storage";
import { requestUpload } from "@/modules/media/uploads";
import { uploadDeps } from "./_deps";
import { resolveUploadListing } from "./_listing";

export const dynamic = "force-dynamic";

/** Permiso de subida de una foto de un aviso de quien pregunta (ver `requestUpload`). */
export async function POST(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null);
  const listing = await resolveUploadListing(body);
  if (!listing) {
    return NextResponse.json({ message: "No encontramos tu publicación." }, { status: 404 });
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
