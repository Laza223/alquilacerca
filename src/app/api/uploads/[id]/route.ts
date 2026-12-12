import { NextResponse } from "next/server";
import { invalidateListing } from "@/modules/listings/cache";
import { confirmUpload } from "@/modules/media/uploads";
import { uploadDeps } from "../_deps";
import { resolveUploadListing } from "../_listing";

export const dynamic = "force-dynamic";

/** Confirma que la foto se subió: comprueba el tamaño, la limpia y la pasa a `ready`. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body: unknown = await request.json().catch(() => null);
  const listing = await resolveUploadListing(body);
  if (!listing) {
    return NextResponse.json({ message: "No encontramos tu publicación." }, { status: 404 });
  }
  const result = await confirmUpload(uploadDeps(), listing, id);
  if (!result.ok) {
    return NextResponse.json(
      { code: result.code, message: result.message },
      { status: result.status },
    );
  }
  // Una foto nueva en un aviso publicado se ve en la ficha al instante.
  // A los buscadores se les avisa al guardar la edición, no por cada foto.
  if (listing.publishedAt) invalidateListing(listing.code, { notifySearch: false });
  return NextResponse.json({ photo: result.photo });
}
