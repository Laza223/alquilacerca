/**
 * Almacenamiento de fotos detrás de una sola interfaz (ver docs/designs/moderacion-y-privacidad.md,
 * "Fotos", y README, "Fotos").
 *
 * - `r2`: Cloudflare R2, si están las cuatro variables `R2_*`. El navegador sube directo con una URL
 *   firmada de un solo uso.
 * - `local`: archivos en `LOCAL_STORAGE_DIR`, solo fuera de producción. Imita a R2: el navegador sube
 *   a `/api/uploads/local` con un permiso firmado que exige el mismo tamaño y una sola subida.
 *
 * En producción sin R2 no hay almacenamiento: pedir una subida falla con un error claro.
 */
import { serverEnv } from "@/lib/env";
import { createLocalStorage } from "./storage-local";
import { createR2Storage } from "./storage-r2";

/** Lo que el navegador necesita para subir un archivo. */
export type UploadTarget = { url: string; method: "PUT"; headers: Record<string, string> };

export type UploadUrlInput = {
  key: string;
  contentType: string;
  contentLength: number;
  expiresInSeconds: number;
};

export type StoredObject = { size: number };

export interface ObjectStorage {
  readonly kind: "r2" | "local";
  /** Permiso de subida atado a la clave, al tipo y al tamaño. Una segunda subida falla. */
  createUploadUrl(input: UploadUrlInput): Promise<UploadTarget>;
  head(key: string): Promise<StoredObject | null>;
  get(key: string): Promise<Buffer | null>;
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  /** Borrar una clave que no existe no es un error. */
  delete(key: string): Promise<void>;
}

export class StorageNotConfiguredError extends Error {
  constructor() {
    super(
      "Falta configurar el almacenamiento de fotos: cargá R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY y R2_BUCKET",
    );
    this.name = "StorageNotConfiguredError";
  }
}

/** Ruta que recibe las subidas del almacenamiento local. */
export const LOCAL_UPLOAD_PATH = "/api/uploads/local";

const STORAGE_KEY = /^photos\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/;

/** Las claves de fotos subidas: `photos/<aviso>/<foto>`. Nada más se acepta. */
export function isPhotoStorageKey(key: string): boolean {
  return STORAGE_KEY.test(key);
}

export function photoStorageKey(listingId: string, photoId: string): string {
  return `photos/${listingId}/${photoId}`;
}

let cached: ObjectStorage | undefined;

export function getStorage(): ObjectStorage {
  if (cached) return cached;
  const env = serverEnv();
  if (env.R2_ACCOUNT_ID && env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY && env.R2_BUCKET) {
    cached = createR2Storage({
      accountId: env.R2_ACCOUNT_ID,
      accessKeyId: env.R2_ACCESS_KEY_ID,
      secretAccessKey: env.R2_SECRET_ACCESS_KEY,
      bucket: env.R2_BUCKET,
    });
  } else if (env.VERCEL_ENV === "production") {
    throw new StorageNotConfiguredError();
  } else {
    cached = createLocalStorage({
      root: env.LOCAL_STORAGE_DIR,
      secret: `local-upload:${env.HASH_SECRET}`,
      uploadPath: LOCAL_UPLOAD_PATH,
    });
  }
  return cached;
}
