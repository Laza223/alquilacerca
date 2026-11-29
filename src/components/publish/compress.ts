/**
 * Compresión en el celular antes de subir (ver docs/designs/flujos.md, "Fotos"): achica cada foto
 * a 1600 píxeles de lado largo y la recomprime en JPEG. Eso también le quita la ubicación.
 * Primero prueba en un Web Worker; si el navegador no puede, en la página. Si las dos fallan
 * (celulares viejos sin memoria), quien llama sube la original (plan B) y el servidor la limpia.
 */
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

async function compressOnPage(file: Blob): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = "async";
    image.src = url;
    await image.decode();
    const size = fitInside(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Sin lienzo");
    context.drawImage(image, 0, 0, size.width, size.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("No se pudo comprimir"))),
        "image/jpeg",
        COMPRESS_QUALITY,
      ),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function compressImage(file: Blob): Promise<Blob> {
  try {
    return await compressInWorker(file);
  } catch {
    return compressOnPage(file);
  }
}
