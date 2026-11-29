/**
 * Almacenamiento local para desarrollo y pruebas, sin cuenta de Cloudflare. Solo fuera de
 * producción (ver `getStorage`).
 *
 * Imita el permiso de subida de R2: `createUploadUrl` devuelve una dirección propia
 * (`/api/uploads/local?permiso=…`) con un permiso firmado que ata la clave, el tipo y el tamaño, y
 * vence. `acceptUpload` rechaza otro tamaño u otro tipo y, como el `If-None-Match: *` de R2, no
 * deja escribir sobre un archivo que ya existe.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import type { ObjectStorage, StoredObject, UploadTarget, UploadUrlInput } from "./storage";

export type LocalStorageConfig = {
  root: string;
  /** Secreto para firmar los permisos. */
  secret: string;
  uploadPath: string;
};

type Permit = { k: string; t: string; n: number; e: number };

export type AcceptUploadResult = { status: 200 | 400 | 403 | 412; error?: string };

export interface LocalStorage extends ObjectStorage {
  readonly kind: "local";
  /** Recibe el PUT del navegador. */
  acceptUpload(request: Request, now?: Date): Promise<AcceptUploadResult>;
}

const SAFE_KEY = /^[A-Za-z0-9][A-Za-z0-9/_-]*$/;

export function createLocalStorage(config: LocalStorageConfig): LocalStorage {
  // Solo corre fuera de producción: se le pide al empaquetador que no siga estas rutas (si no,
  // sumaría todo el proyecto a la función del servidor).
  const root = path.resolve(/*turbopackIgnore: true*/ process.cwd(), config.root);

  function fileFor(key: string): string {
    if (!SAFE_KEY.test(key) || key.includes("..") || key.includes("//")) {
      throw new Error(`Clave de almacenamiento inválida: ${key}`);
    }
    return path.join(/*turbopackIgnore: true*/ root, ...key.split("/"));
  }

  const sign = (payload: string) =>
    createHmac("sha256", config.secret).update(payload).digest("base64url");

  function readPermit(token: string | null, now: Date): Permit | null {
    if (!token || token.length > 2048) return null;
    const [payload, signature] = token.split(".");
    if (!payload || !signature) return null;
    const expected = Buffer.from(sign(payload));
    const given = Buffer.from(signature);
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
    try {
      const permit = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Permit;
      return permit.e * 1000 > now.getTime() ? permit : null;
    } catch {
      return null;
    }
  }

  async function readBody(request: Request, limit: number): Promise<Buffer | null> {
    if (!request.body) return Buffer.alloc(0);
    const reader = request.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    return Buffer.concat(chunks);
  }

  return {
    kind: "local",

    async createUploadUrl(input: UploadUrlInput): Promise<UploadTarget> {
      fileFor(input.key);
      const permit: Permit = {
        k: input.key,
        t: input.contentType,
        n: input.contentLength,
        e: Math.floor(Date.now() / 1000) + input.expiresInSeconds,
      };
      const payload = Buffer.from(JSON.stringify(permit)).toString("base64url");
      return {
        url: `${config.uploadPath}?permiso=${payload}.${sign(payload)}`,
        method: "PUT",
        headers: { "Content-Type": input.contentType, "If-None-Match": "*" },
      };
    },

    async acceptUpload(request: Request, now: Date = new Date()): Promise<AcceptUploadResult> {
      const permit = readPermit(new URL(request.url).searchParams.get("permiso"), now);
      if (!permit) return { status: 403, error: "Permiso de subida inválido o vencido" };
      if (request.headers.get("content-type") !== permit.t) {
        return { status: 403, error: "El tipo de archivo no coincide con el permiso" };
      }
      if (request.headers.get("if-none-match") !== "*") {
        return { status: 403, error: "Falta If-None-Match" };
      }
      const declared = request.headers.get("content-length");
      if (declared !== null && Number(declared) !== permit.n) {
        return { status: 403, error: "El tamaño no coincide con el permiso" };
      }
      const body = await readBody(request, permit.n);
      if (!body || body.length !== permit.n) {
        return { status: 400, error: "El tamaño no coincide con el permiso" };
      }
      const file = fileFor(permit.k);
      await mkdir(path.dirname(file), { recursive: true });
      try {
        await writeFile(file, body, { flag: "wx" });
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "EEXIST") {
          return { status: 412, error: "El permiso ya se usó" };
        }
        throw error;
      }
      return { status: 200 };
    },

    async head(key: string): Promise<StoredObject | null> {
      try {
        const info = await stat(fileFor(key));
        return { size: info.size };
      } catch {
        return null;
      }
    },

    async get(key: string): Promise<Buffer | null> {
      try {
        return await readFile(fileFor(key));
      } catch {
        return null;
      }
    },

    async put(key: string, body: Buffer): Promise<void> {
      const file = fileFor(key);
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, body);
    },

    async delete(key: string): Promise<void> {
      await rm(fileFor(key), { force: true });
    },
  };
}
