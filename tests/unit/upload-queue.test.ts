/**
 * Cola de subida de fotos (P-25) sin navegador: reintentos, verificación anti-bot que vuelve a
 * hacer falta y fotos borradas. El pedido, la subida y la compresión son de mentira.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as UploadQueueModule from "@/components/publish/upload-queue";

vi.mock("@/components/tracking/track", () => ({ track: vi.fn() }));
vi.mock("@/components/publish/compress", () => ({
  compressImage: async (file: File) => file,
}));

type Queue = typeof UploadQueueModule;

const LISTING = "aviso-1";
const photo = (id: string) => ({ id, storageKey: `photos/${id}`, width: 10, height: 10 });

/** Cómo termina cada PUT, en orden: un código o "network". Sin nada anotado, sale bien. */
let puts: (number | "network")[] = [];
/** Lo que se le pidió a cada ruta, en orden. */
let calls: { url: string; body: Record<string, unknown> }[] = [];
/** Cómo contesta cada pedido, en orden: estado y cuerpo, o "network". */
let replies: ([number, Record<string, unknown>] | "network")[] = [];

class FakeXhr {
  status = 0;
  upload = { addEventListener: () => {} };
  private handlers = new Map<string, () => void>();
  open() {}
  setRequestHeader() {}
  addEventListener(name: string, handler: () => void) {
    this.handlers.set(name, handler);
  }
  send() {
    const outcome = puts.shift() ?? 200;
    queueMicrotask(() => {
      if (outcome === "network") return this.handlers.get("error")?.();
      this.status = outcome;
      this.handlers.get("load")?.();
    });
  }
}

const permit = (photoId: string): [number, Record<string, unknown>] => [
  200,
  { photoId, upload: { url: "/subir", headers: {} } },
];
const confirmed = (id: string): [number, Record<string, unknown>] => [200, { photo: photo(id) }];
const MISSING: [number, Record<string, unknown>] = [
  409,
  { code: "missing", message: "La foto no terminó de subir. Probá de nuevo." },
];

let lib: Queue;

beforeEach(async () => {
  puts = [];
  calls = [];
  replies = [];
  vi.stubGlobal("XMLHttpRequest", FakeXhr);
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    calls.push({ url, body: JSON.parse(String(init?.body ?? "{}")) });
    const reply = replies.shift();
    if (!reply) throw new Error(`pedido inesperado a ${url}`);
    if (reply === "network") throw new TypeError("Failed to fetch");
    return new Response(JSON.stringify(reply[1]), { status: reply[0] });
  });
  vi.resetModules();
  lib = await import("@/components/publish/upload-queue");
  lib.uploadQueue.setTokenProvider(async () => "token");
});

const only = () => lib.uploadQueue.getSnapshot().items[0]!;

async function settled(status: "done" | "error") {
  await vi.waitFor(() => expect(only().status).toBe(status));
  return only();
}

const addOne = () =>
  lib.uploadQueue.add(LISTING, [new File(["foto"], "a.jpg", { type: "image/jpeg" })]);

const permitCalls = () => calls.filter((call) => call.url === "/api/uploads");

describe("reintentar", () => {
  it("si la subida se cortó, el permiso nuevo reemplaza al anterior", async () => {
    replies = [permit("p1")];
    puts = ["network"];
    addOne();
    await settled("error");

    replies = [MISSING, permit("p2"), confirmed("p2")];
    lib.uploadQueue.retry(only().localId);
    await settled("done");
    expect(permitCalls()[1]!.body.replaces).toBe("p1");
    // El permiso reemplazado ya no cuenta como foto pendiente.
    expect(lib.uploadQueue.isForgotten("p1")).toBe(true);
    expect(only().photo?.id).toBe("p2");
  });

  it("si la foto ya había llegado y se perdió la respuesta, no sube otra", async () => {
    replies = [permit("p1"), "network"];
    addOne();
    await settled("error");

    replies = [confirmed("p1")];
    lib.uploadQueue.retry(only().localId);
    await settled("done");
    expect(permitCalls()).toHaveLength(1);
  });
});

describe("verificación anti-bot", () => {
  it("si el servidor la vuelve a pedir, la consigue y reintenta sola", async () => {
    lib.uploadQueue.markVerified(LISTING);
    replies = [[403, { code: "captcha", message: "No pudimos verificar." }], permit("p1")];
    replies.push(confirmed("p1"));
    addOne();
    await settled("done");
    expect(permitCalls().map((call) => call.body.turnstileToken)).toEqual([null, "token"]);
  });

  it("si vuelve a fallar, deja de insistir", async () => {
    const captcha: [number, Record<string, unknown>] = [403, { code: "captcha", message: "No." }];
    replies = [captcha, captcha];
    addOne();
    await settled("error");
    expect(permitCalls()).toHaveLength(2);
  });
});

describe("borrar", () => {
  it("quitar una que falló devuelve su permiso, para borrarlo en el servidor", async () => {
    replies = [permit("p1")];
    puts = [500];
    addOne();
    await settled("error");
    expect(lib.uploadQueue.remove(only().localId)).toBe("p1");
    expect(lib.uploadQueue.getSnapshot().items).toEqual([]);
  });

  it.each([
    ["se borra en el servidor, queda anotada", async () => ({ ok: true }), true],
    ["el servidor no la borra, no se anota", async () => ({ ok: false }), false],
    ["no hay conexión, no se anota", async () => Promise.reject(new TypeError("x")), false],
  ])("quitar: si %s", async (_case, outcome, forgotten) => {
    replies = [permit("p1")];
    puts = [500];
    addOne();
    await settled("error");
    const deleteOnServer = vi.fn(outcome);
    lib.uploadQueue.discard(only().localId, deleteOnServer);
    expect(lib.uploadQueue.getSnapshot().items).toEqual([]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(deleteOnServer).toHaveBeenCalledWith("p1");
    // Lo que no se pudo borrar lo levanta la limpieza al volver a entrar.
    expect(lib.uploadQueue.isForgotten("p1")).toBe(forgotten);
  });

  it("quitar sin conexión: borra en el servidor apenas vuelve", async () => {
    const browser = new EventTarget();
    vi.stubGlobal("window", browser);
    replies = [permit("p1")];
    puts = [500];
    addOne();
    await settled("error");
    const deleteOnServer = vi
      .fn<() => Promise<{ ok: boolean }>>()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValue({ ok: true });
    lib.uploadQueue.discard(only().localId, deleteOnServer);
    await new Promise((resolve) => setTimeout(resolve, 0));
    browser.dispatchEvent(new Event("online"));
    await vi.waitFor(() => expect(lib.uploadQueue.isForgotten("p1")).toBe(true));
    expect(deleteOnServer).toHaveBeenCalledTimes(2);
    vi.unstubAllGlobals();
  });

  it("una que el servidor rechazó y borró ya no ocupa lugar ni se cuenta como pendiente", async () => {
    replies = [permit("p1"), [422, { code: "invalid_image", message: "No pudimos leerla." }]];
    addOne();
    await settled("error");
    expect(only().photoId).toBeNull();
    // La vista previa armada antes todavía la trae como pendiente.
    expect(lib.uploadQueue.isForgotten("p1")).toBe(true);
  });

  it("si el servidor ya la tiene lista, la que figuraba fallida queda como subida", async () => {
    replies = [permit("p1"), "network"];
    addOne();
    await settled("error");
    const shown = vi.fn();
    lib.uploadQueue.onCompleted(shown);
    lib.uploadQueue.settle([photo("p1")]);
    expect(only()).toMatchObject({ status: "done", photo: photo("p1"), error: null });
    // La pantalla abierta tiene que enterarse, para sumarla a la grilla.
    expect(shown).toHaveBeenCalledWith(photo("p1"), LISTING);
  });

  it("una foto borrada sale de la cola y queda anotada: no vuelve al entrar de nuevo", async () => {
    replies = [permit("p1"), confirmed("p1")];
    addOne();
    await settled("done");
    lib.uploadQueue.forget("p1");
    expect(lib.uploadQueue.getSnapshot().items).toEqual([]);
    expect(lib.uploadQueue.isForgotten("p1")).toBe(true);
    expect(lib.uploadQueue.isForgotten("p2")).toBe(false);
  });
});

describe("esperar las fotos", () => {
  it("sin fotos en camino no hay nada que esperar", () => {
    expect(lib.waitForUploads()).toBeNull();
  });

  it("se cumple cuando terminan, y las que fallaron no traban", async () => {
    replies = [permit("p1"), confirmed("p1")];
    addOne();
    await lib.waitForUploads();
    expect(only().status).toBe("done");

    replies = [permit("p2")];
    puts = [500];
    lib.uploadQueue.add(LISTING, [new File(["foto"], "b.jpg", { type: "image/jpeg" })]);
    await lib.waitForUploads();
    expect(lib.uploadQueue.getSnapshot().items[1]!.status).toBe("error");
  });
});
