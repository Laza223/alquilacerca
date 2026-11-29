/**
 * Alternativa local del subdominio de imágenes (ver src/modules/media/images.ts).
 * Solo acepta los anchos permitidos, las fotos de prueba (`demo/`) y las fotos subidas al
 * almacenamiento local (`photos/`). No funciona en producción.
 */
import sharp from "sharp";
import { renderDemoPhoto } from "@/modules/media/demo-photos";
import { isAllowedWidth, isValidStorageKey } from "@/modules/media/images";
import { getStorage, isPhotoStorageKey } from "@/modules/media/storage";

async function renderStoredPhoto(key: string, width: number, format: "webp" | "jpeg") {
  const storage = getStorage();
  if (storage.kind !== "local") return null;
  const file = await storage.get(key);
  if (!file) return null;
  const resized = sharp(file).rotate().resize({ width, withoutEnlargement: true });
  return format === "webp"
    ? resized.webp({ quality: 80 }).toBuffer()
    : resized.jpeg({ quality: 80 }).toBuffer();
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ width: string; key: string[] }> },
) {
  if (process.env.VERCEL_ENV === "production") return new Response(null, { status: 404 });
  const { width: widthParam, key: parts } = await params;
  const width = Number(widthParam);
  const key = parts.map((part) => decodeURIComponent(part)).join("/");
  const demo = key.startsWith("demo/");
  if (!isAllowedWidth(width) || !isValidStorageKey(key) || (!demo && !isPhotoStorageKey(key))) {
    return new Response(null, { status: 404 });
  }
  const format = request.headers.get("accept")?.includes("image/webp") ? "webp" : "jpeg";
  const body = demo
    ? await renderDemoPhoto(key, width, format)
    : await renderStoredPhoto(key, width, format);
  if (!body) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": `image/${format}`,
      "Cache-Control": "public, max-age=31536000, immutable",
      Vary: "Accept",
    },
  });
}
