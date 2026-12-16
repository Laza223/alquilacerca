"use client";

/**
 * Cola de subida de fotos (P-25). Vive a nivel de módulo, fuera de las pantallas: las fotos siguen
 * subiendo mientras el dueño avanza de paso, y también mientras va y vuelve del login.
 *
 * Cada foto: se comprime en el celular → pide permiso → sube directo al almacenamiento con avance →
 * se confirma. Suben dos a la vez. La primera foto de un aviso pasa sola, porque el permiso pide la
 * verificación anti-bot. Sin conexión, la cola se pausa y sigue cuando vuelve.
 */
import { useSyncExternalStore } from "react";
import { track } from "@/components/tracking/track";
import { compressImage } from "./compress";
import { isHeicFile, PLAN_B_TYPES } from "./image-format";

export type UploadStatus =
  "waiting" | "compressing" | "uploading" | "confirming" | "done" | "error";

export type ConfirmedPhoto = {
  id: string;
  storageKey: string;
  width: number | null;
  height: number | null;
};

export type UploadItem = {
  localId: string;
  listingId: string;
  fileName: string;
  previewUrl: string;
  status: UploadStatus;
  /** 0 a 1, solo mientras sube. */
  progress: number;
  error: string | null;
  /** El error se arregla reintentando (corte de red, permiso vencido). */
  retryable: boolean;
  /** Id de la foto en el servidor: existe desde que se dio el permiso de subida. */
  photoId: string | null;
  photo: ConfirmedPhoto | null;
};

type Internal = UploadItem & {
  file: File;
  blob: Blob | null;
  original: boolean;
  /** Ya se reintentó solo porque el servidor pidió la verificación de nuevo. */
  verificationRetried: boolean;
};

export type QueueSnapshot = {
  items: readonly UploadItem[];
  offline: boolean;
};

const CONCURRENCY = 2;

class UploadError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
    readonly code?: string,
  ) {
    super(message);
  }
}

const NETWORK_ERROR = "Se cortó la conexión. Tocá para reintentar.";

let items: Internal[] = [];
let snapshot: QueueSnapshot = { items: [], offline: false };
let offline = false;
const running = new Set<string>();
/** Avisos que ya tienen al menos una foto aceptada: ya no piden verificación. */
const verifiedListings = new Set<string>();
/** Fotos borradas en esta visita: la pantalla guardada en el navegador todavía puede traerlas. */
const forgotten = new Set<string>();
let tokenProvider: (() => Promise<string | null>) | null = null;
const listeners = new Set<() => void>();
const completedListeners = new Set<(photo: ConfirmedPhoto, listingId: string) => void>();
let sequence = 0;

function publish() {
  snapshot = {
    offline,
    items: items.map((item): UploadItem => ({
      localId: item.localId,
      listingId: item.listingId,
      fileName: item.fileName,
      previewUrl: item.previewUrl,
      status: item.status,
      progress: item.progress,
      error: item.error,
      retryable: item.retryable,
      photoId: item.photoId,
      photo: item.photo,
    })),
  };
  for (const listener of listeners) listener();
}

function patch(localId: string, changes: Partial<Internal>) {
  items = items.map((item) => (item.localId === localId ? { ...item, ...changes } : item));
  publish();
}

function find(localId: string): Internal | undefined {
  return items.find((item) => item.localId === localId);
}

function isOffline() {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

if (typeof window !== "undefined") {
  window.addEventListener("online", () => {
    offline = false;
    // Lo que se cortó por la red vuelve a la fila solo.
    items = items.map((item) =>
      item.status === "error" && item.retryable && item.error === NETWORK_ERROR
        ? { ...item, status: "waiting", error: null }
        : item,
    );
    publish();
    pump();
  });
  window.addEventListener("offline", () => {
    offline = true;
    publish();
  });
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  try {
    return (await response.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

async function postJson(url: string, body?: unknown): Promise<Record<string, unknown>> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new UploadError(NETWORK_ERROR, true);
  }
  const data = await readJson(response);
  if (!response.ok) {
    const code = typeof data.code === "string" ? data.code : undefined;
    const message =
      typeof data.message === "string" ? data.message : "No se pudo subir. Probá de nuevo.";
    // Permiso vencido, fila borrada o verificación fallida se arreglan reintentando; el resto, no.
    const retryable =
      response.status >= 500 || ["captcha", "missing", "not_found"].includes(code ?? "");
    throw new UploadError(message, retryable, code);
  }
  return data;
}

function putFile(
  target: { url: string; headers: Record<string, string> },
  blob: Blob,
  onProgress: (value: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", target.url);
    for (const [name, value] of Object.entries(target.headers)) {
      // El navegador pone el largo él solo y no deja escribirlo.
      if (name.toLowerCase() === "content-length") continue;
      xhr.setRequestHeader(name, value);
    }
    xhr.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    });
    xhr.addEventListener("load", () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new UploadError("No se pudo subir. Tocá para reintentar.", true));
    });
    xhr.addEventListener("error", () => reject(new UploadError(NETWORK_ERROR, true)));
    xhr.addEventListener("abort", () => reject(new UploadError(NETWORK_ERROR, true)));
    xhr.send(blob);
  });
}

async function prepare(item: Internal): Promise<{ blob: Blob; original: boolean }> {
  if (item.blob) return { blob: item.blob, original: item.original };
  patch(item.localId, { status: "compressing" });
  try {
    const blob = await compressImage(item.file);
    patch(item.localId, { blob, original: false });
    return { blob, original: false };
  } catch {
    // Plan B: se sube la original y el servidor la achica y le saca los datos.
    if (PLAN_B_TYPES.has(item.file.type)) {
      patch(item.localId, { blob: item.file, original: true });
      return { blob: item.file, original: true };
    }
    const heic = await isHeicFile(item.file);
    track("photo_upload_failed", {
      stage: "compress",
      type: item.file.type || "sin_tipo",
      heic,
    });
    throw new UploadError(
      heic
        ? "No pudimos abrir esta foto HEIC. Sacala de nuevo como JPEG o probá desde otro navegador."
        : "No pudimos leer esta foto. Probá con una en JPG o PNG.",
      false,
    );
  }
}

/** Códigos de la confirmación que significan que ese permiso no sirve y hay que subir de nuevo. */
const UPLOAD_AGAIN = new Set(["missing", "not_found", "size_mismatch"]);

async function confirm(photoId: string, listingId: string): Promise<ConfirmedPhoto> {
  const data = await postJson(`/api/uploads/${photoId}`, { listingId });
  return data.photo as ConfirmedPhoto;
}

function finish(localId: string, listingId: string, photo: ConfirmedPhoto) {
  patch(localId, { status: "done", photo, blob: null });
  for (const listener of completedListeners) listener(photo, listingId);
}

async function runUpload(localId: string) {
  const start = find(localId);
  if (!start) return;
  try {
    // Un intento anterior llegó a pedir permiso: puede que la foto ya esté y se haya perdido solo
    // la respuesta. Subirla otra vez la duplicaría.
    if (start.photoId) {
      patch(localId, { status: "confirming", progress: 1 });
      try {
        finish(localId, start.listingId, await confirm(start.photoId, start.listingId));
        return;
      } catch (error) {
        if (!(error instanceof UploadError && UPLOAD_AGAIN.has(error.code ?? ""))) throw error;
      }
    }
    const { blob, original } = await prepare(start);
    patch(localId, { status: "uploading", progress: 0 });

    const needsToken = !verifiedListings.has(start.listingId);
    const turnstileToken = needsToken && tokenProvider ? await tokenProvider() : null;
    const permit = await postJson("/api/uploads", {
      listingId: start.listingId,
      contentType: blob.type || "image/jpeg",
      bytes: blob.size,
      original,
      turnstileToken,
      replaces: start.photoId,
    });
    verifiedListings.add(start.listingId);
    const photoId = String(permit.photoId);
    // El anterior quedó reemplazado: una pantalla armada antes no tiene que contarlo como pendiente.
    if (start.photoId) forgotten.add(start.photoId);
    patch(localId, { photoId });
    const upload = permit.upload as { url: string; headers: Record<string, string> };

    await putFile(upload, blob, (value) => patch(localId, { progress: value }));
    patch(localId, { status: "confirming", progress: 1 });

    finish(localId, start.listingId, await confirm(photoId, start.listingId));
  } catch (error) {
    const known = error instanceof UploadError ? error : null;
    // El servidor la rechazó y borró su fila: ese permiso ya no ocupa lugar.
    if (known?.code === "invalid_image" || known?.code === "size_mismatch") {
      const rejected = find(localId)?.photoId;
      if (rejected) forgotten.add(rejected);
      patch(localId, { photoId: null });
    }
    if (known?.code === "captcha") {
      verifiedListings.delete(start.listingId);
      // El navegador creía tenerla pasada y el servidor ya no: se consigue y se reintenta, una vez.
      if (!start.verificationRetried) {
        patch(localId, { status: "waiting", progress: 0, verificationRetried: true });
        return;
      }
    }
    // Se registran los rechazos del servidor y lo inesperado. No los cortes de red ni la
    // compresión, que ya se registró en `prepare`.
    if (!known || known.code) {
      track("photo_upload_failed", {
        stage: "upload",
        type: start.file.type || "sin_tipo",
        code: known?.code ?? "unknown",
      });
    }
    patch(localId, {
      status: "error",
      error: known?.message ?? "No se pudo subir. Tocá para reintentar.",
      retryable: known?.retryable ?? true,
    });
  } finally {
    running.delete(localId);
    pump();
  }
}

function pump() {
  if (offline || isOffline()) {
    if (!offline) {
      offline = true;
      publish();
    }
    return;
  }
  for (const item of items) {
    if (running.size >= CONCURRENCY) return;
    if (item.status !== "waiting" || running.has(item.localId)) continue;
    // Mientras el aviso no tenga una foto aceptada, de a una: la primera lleva la verificación.
    const blocked =
      !verifiedListings.has(item.listingId) &&
      items.some((other) => other.listingId === item.listingId && running.has(other.localId));
    if (blocked) continue;
    running.add(item.localId);
    void runUpload(item.localId);
  }
}

export const uploadQueue = {
  add(listingId: string, files: readonly File[]) {
    const added: Internal[] = files.map((file) => ({
      localId: `u${++sequence}`,
      listingId,
      fileName: file.name,
      previewUrl: URL.createObjectURL(file),
      status: "waiting",
      progress: 0,
      error: null,
      retryable: true,
      photoId: null,
      photo: null,
      file,
      blob: null,
      original: false,
      verificationRetried: false,
    }));
    items = [...items, ...added];
    publish();
    pump();
  },
  retry(localId: string) {
    const item = find(localId);
    if (!item || item.status !== "error") return;
    patch(localId, { status: "waiting", error: null, progress: 0, verificationRetried: false });
    pump();
  },
  /** Saca una foto de la fila. Devuelve su permiso, si tenía, para borrarlo en el servidor. */
  remove(localId: string): string | null {
    const item = find(localId);
    if (!item || running.has(localId)) return null;
    URL.revokeObjectURL(item.previewUrl);
    items = items.filter((other) => other.localId !== localId);
    publish();
    return item.photoId;
  },
  /**
   * "Quitar" una que no se subió. Solo queda anotada si el servidor la borró. Sin conexión se
   * vuelve a pedir apenas vuelve; si no llega a pasar, la limpieza al entrar a Fotos la levanta.
   */
  discard(localId: string, deleteOnServer: (photoId: string) => Promise<{ ok: boolean }>) {
    const photoId = uploadQueue.remove(localId);
    if (!photoId) return;
    const attempt = () => {
      deleteOnServer(photoId)
        .then((result) => {
          if (result.ok) uploadQueue.forget(photoId);
        })
        .catch(() => {
          if (typeof window !== "undefined") {
            window.addEventListener("online", attempt, { once: true });
          }
        });
    };
    attempt();
  },
  /**
   * El servidor ya tiene listas estas fotos. Si alguna figuraba fallida es porque se perdió solo la
   * respuesta: queda como subida, sin botones que la puedan borrar por error.
   */
  settle(ready: readonly ConfirmedPhoto[]) {
    for (const item of items) {
      if (item.status !== "error") continue;
      const photo = ready.find((other) => other.id === item.photoId);
      if (!photo) continue;
      patch(item.localId, { error: null });
      finish(item.localId, item.listingId, photo);
    }
  },
  /** Una foto ya subida que se borró: sale de la fila y no vuelve a aparecer. */
  forget(photoId: string) {
    forgotten.add(photoId);
    items = items.filter((item) => item.photoId !== photoId && item.photo?.id !== photoId);
    publish();
  },
  isForgotten(photoId: string): boolean {
    return forgotten.has(photoId);
  },
  /** El aviso ya tiene fotos aceptadas (vienen del servidor): no hace falta verificar de nuevo. */
  markVerified(listingId: string) {
    verifiedListings.add(listingId);
  },
  /** Se borraron todas las fotos: la próxima vuelve a pedir la verificación. */
  markUnverified(listingId: string) {
    verifiedListings.delete(listingId);
  },
  setTokenProvider(provider: (() => Promise<string | null>) | null) {
    tokenProvider = provider;
  },
  onCompleted(listener: (photo: ConfirmedPhoto, listingId: string) => void) {
    completedListeners.add(listener);
    return () => {
      completedListeners.delete(listener);
    };
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  getSnapshot(): QueueSnapshot {
    return snapshot;
  },
};

const SERVER_SNAPSHOT: QueueSnapshot = { items: [], offline: false };

export function useUploadQueue(): QueueSnapshot {
  return useSyncExternalStore(
    uploadQueue.subscribe,
    uploadQueue.getSnapshot,
    () => SERVER_SNAPSHOT,
  );
}

/**
 * Se cumple cuando no queda ninguna foto en camino (las que fallaron no se esperan). `null` si no
 * hay nada que esperar. Se usa antes de salir del sitio, que es cuando la fila se pierde.
 */
export function waitForUploads(): Promise<void> | null {
  const busy = () => items.some((item) => item.status !== "done" && item.status !== "error");
  if (!busy()) return null;
  return new Promise((resolve) => {
    const stop = uploadQueue.subscribe(() => {
      if (busy()) return;
      stop();
      resolve();
    });
  });
}

/** Fotos del aviso que el servidor ya conoce (con permiso dado), terminadas o no. */
export function registeredCount(snapshotValue: QueueSnapshot, listingId: string): number {
  return snapshotValue.items.filter(
    (item) => item.listingId === listingId && item.photoId !== null && item.status !== "error",
  ).length;
}

/** Fotos de un aviso que todavía no terminaron (incluye las que fallaron). */
export function unfinishedFor(snapshotValue: QueueSnapshot, listingId: string): UploadItem[] {
  return snapshotValue.items.filter(
    (item) => item.listingId === listingId && item.status !== "done",
  );
}
