/**
 * Comprime una foto fuera del hilo principal, así la pantalla no se traba con fotos grandes.
 * Al redibujar en un lienzo se pierden todos los datos del archivo original, incluida la ubicación.
 */
import { fitInside } from "./image-size";

type CompressRequest = { id: number; file: Blob; maxSide: number; quality: number };

self.addEventListener("message", async (event: MessageEvent<CompressRequest>) => {
  const { id, file, maxSide, quality } = event.data;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const size = fitInside(bitmap.width, bitmap.height, maxSide);
    const canvas = new OffscreenCanvas(size.width, size.height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Sin lienzo");
    context.drawImage(bitmap, 0, 0, size.width, size.height);
    bitmap.close();
    const blob = await canvas.convertToBlob({ type: "image/jpeg", quality });
    self.postMessage({ id, blob, ...size });
  } catch (error) {
    self.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
  }
});
