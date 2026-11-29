import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { findCurrentListing } from "@/modules/listings/drafts";
import { confirmUpload } from "@/modules/media/uploads";
import { readViewer } from "@/app/publicar/_lib/context";
import { uploadDeps } from "../_deps";

export const dynamic = "force-dynamic";

/** Confirma que la foto se subió: comprueba el tamaño, la limpia y la pasa a `ready`. */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { viewer } = await readViewer();
  const listing = await findCurrentListing(getDb(), viewer);
  if (!listing) {
    return NextResponse.json({ message: "No encontramos tu aviso." }, { status: 404 });
  }
  const result = await confirmUpload(uploadDeps(), listing, id);
  if (!result.ok) {
    return NextResponse.json(
      { code: result.code, message: result.message },
      { status: result.status },
    );
  }
  return NextResponse.json({ photo: result.photo });
}
