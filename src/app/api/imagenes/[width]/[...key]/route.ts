/**
 * Alternativa local del subdominio de imágenes (ver src/modules/media/images.ts).
 * Solo acepta los anchos permitidos y las fotos de prueba. No funciona en producción.
 */
import { renderDemoPhoto } from "@/modules/media/demo-photos";
import { isAllowedWidth, isValidStorageKey } from "@/modules/media/images";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ width: string; key: string[] }> },
) {
  if (process.env.VERCEL_ENV === "production") return new Response(null, { status: 404 });
  const { width: widthParam, key: parts } = await params;
  const width = Number(widthParam);
  const key = parts.map((part) => decodeURIComponent(part)).join("/");
  if (!isAllowedWidth(width) || !isValidStorageKey(key) || !key.startsWith("demo/")) {
    return new Response(null, { status: 404 });
  }
  const format = request.headers.get("accept")?.includes("image/webp") ? "webp" : "jpeg";
  const body = await renderDemoPhoto(key, width, format);
  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": `image/${format}`,
      "Cache-Control": "public, max-age=31536000, immutable",
      Vary: "Accept",
    },
  });
}
