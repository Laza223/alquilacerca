/**
 * Compresión en el celular antes de subir (ver docs/designs/flujos.md, "Fotos"): achica cada foto
 * a 1600 píxeles de lado largo y la recomprime en JPEG. Eso también le quita la ubicación.
 * Primero prueba en un Web Worker; si el navegador no puede, en la página; si es HEIC y el navegador
 * no lo abre, con `heic-to`. Si todo falla (celulares viejos sin memoria), quien llama sube la
 * original (plan B) y el servidor la limpia.
 */
import { isHeicFile } from "./image-format";
import { COMPRESS_MAX_SIDE, COMPRESS_QUALITY, fitInside } from "./image-size";

type WorkerResponse = { id: number; blob?: Blob; error?: string };

const WORKER_TIMEOUT_MS = 45_000;
let worker: Worker | null = null;
let workerBroken = false;
let nextId = 1;

function getWorker(): Worker | null {
  if (workerBroken || typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined") {
    return null;
  }
  try {
    worker ??= new Worker(new URL("./compress.worker.ts", import.meta.url), { type: "module" });
    return worker;
  } catch {
    workerBroken = true;
    return null;
  }
}

function compressInWorker(file: Blob): Promise<Blob> {
  const target = getWorker();
  if (!target) return Promise.reject(new Error("Sin worker"));
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("La compresión tardó demasiado"));
    }, WORKER_TIMEOUT_MS);
    const onMessage = (event: MessageEvent<WorkerResponse>) => {
      if (event.data.id !== id) return;
      cleanup();
      if (event.data.blob) resolve(event.data.blob);
      else reject(new Error(event.data.error ?? "No se pudo comprimir"));
    };
    const onError = () => {
      cleanup();
      workerBroken = true;
      reject(new Error("El worker falló"));
    };
    function cleanup() {
      clearTimeout(timer);
      target?.removeEventListener("message", onMessage);
      target?.removeEventListener("error", onError);
    }
    target.addEventListener("message", onMessage);
    target.addEventListener("error", onError);
    target.postMessage({ id, file, maxSide: COMPRESS_MAX_SIDE, quality: COMPRESS_QUALITY });
  });
}

/** Dibuja la imagen achicada en un lienzo de la página y la saca como JPEG. */
function encodeOnPage(source: CanvasImageSource, width: number, height: number): Promise<Blob> {
  const size = fitInside(width, height);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext("2d");
  if (!context) return Promise.reject(new Error("Sin lienzo"));
  context.drawImage(source, 0, 0, size.width, size.height);
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("No se pudo comprimir"))),
      "image/jpeg",
      COMPRESS_QUALITY,
    ),
  );
}

async function compressOnPage(file: Blob): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = "async";
    image.src = url;
    await image.decode();
    return await encodeOnPage(image, image.naturalWidth, image.naturalHeight);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * HEIC (fotos de iPhone) en un navegador que no lo abre solo, como Chrome o Firefox. Safari sí lo
 * abre y no pasa por acá. La librería pesa unos MB: se baja recién cuando aparece una foto así.
 */
async function compressHeic(file: Blob): Promise<Blob> {
  const { heicTo } = await import("heic-to");
  const bitmap = await heicTo({ blob: file, type: "bitmap" });
  try {
    return await encodeOnPage(bitmap, bitmap.width, bitmap.height);
  } finally {
    bitmap.close();
  }
}

export async function compressImage(file: Blob): Promise<Blob> {
  try {
    return await compressInWorker(file);
  } catch {
    // Sigue abajo.
  }
  try {
    return await compressOnPage(file);
  } catch (error) {
    if (await isHeicFile(file)) return compressHeic(file);
    throw error;
  }
}
