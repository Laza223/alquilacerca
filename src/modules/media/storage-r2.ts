/**
 * Cloudflare R2 por su API compatible con S3, firmada con `aws4fetch`
 * (https://developers.cloudflare.com/r2/examples/aws/aws4fetch/).
 *
 * Permiso de subida: URL firmada de PUT (vence a los `expiresInSeconds`, entre 1 segundo y 7 días)
 * que firma también `Content-Type`, `Content-Length` e `If-None-Match: *`:
 * - R2 rechaza con 403 un `Content-Type` distinto del firmado (documentado).
 * - `If-None-Match: *` en PutObject es atómico en R2: si el archivo ya existe, la subida falla.
 *   Eso hace que el permiso sirva una sola vez.
 * - La documentación de R2 no dice si hace cumplir `Content-Length`; por eso la confirmación de la
 *   subida vuelve a comparar el tamaño guardado con el pedido.
 *
 * El bucket necesita una regla CORS que permita PUT desde el sitio con esos dos encabezados
 * (ver README, "Fotos").
 */
import { AwsClient } from "aws4fetch";
import type { ObjectStorage, StoredObject, UploadTarget, UploadUrlInput } from "./storage";

export type R2Config = {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
};

const PUT_ATTEMPTS = 4;
const PUT_RETRY_MS = 100;

export function createR2Storage(config: R2Config): ObjectStorage {
  const client = new AwsClient({
    accessKeyId: config.accessKeyId,
    secretAccessKey: config.secretAccessKey,
    service: "s3",
    region: "auto",
  });
  const base = `https://${config.accountId}.r2.cloudflarestorage.com/${config.bucket}`;
  const objectUrl = (key: string) => `${base}/${key.split("/").map(encodeURIComponent).join("/")}`;

  async function expectOk(response: Response, action: string, allow: number[] = []) {
    if (response.ok || allow.includes(response.status)) return;
    throw new Error(`R2 ${action} respondió ${response.status}: ${await response.text()}`);
  }

  /**
   * PUT desde el servidor. No usa `client.fetch`: ese le pasa a `fetch` un `Request`, y el `fetch`
   * de Next lo rearma con `request.body`, que es un stream. El pedido sale sin `Content-Length` y
   * R2 responde 411. Por eso acá se firma y se manda la URL con los bytes aparte, y se reintenta
   * ante un 429 o un error del servidor.
   */
  async function sendPut(url: string, body: Uint8Array<ArrayBuffer>, contentType: string) {
    for (let attempt = 1; ; attempt++) {
      const signed = await client.sign(url, {
        method: "PUT",
        headers: { "Content-Type": contentType },
        body,
      });
      const response = await fetch(signed.url, { method: "PUT", headers: signed.headers, body });
      const transient = response.status === 429 || response.status >= 500;
      if (!transient || attempt === PUT_ATTEMPTS) return response;
      await new Promise((resolve) => setTimeout(resolve, PUT_RETRY_MS * 2 ** (attempt - 1)));
    }
  }

  return {
    kind: "r2",

    async createUploadUrl(input: UploadUrlInput): Promise<UploadTarget> {
      const url = new URL(objectUrl(input.key));
      url.searchParams.set("X-Amz-Expires", String(input.expiresInSeconds));
      const browserHeaders = { "Content-Type": input.contentType, "If-None-Match": "*" };
      const signed = await client.sign(
        new Request(url, {
          method: "PUT",
          headers: { ...browserHeaders, "Content-Length": String(input.contentLength) },
        }),
        { aws: { signQuery: true, allHeaders: true } },
      );
      // El navegador pone solo el `Content-Length` con el tamaño real del archivo.
      return { url: signed.url, method: "PUT", headers: browserHeaders };
    },

    async head(key: string): Promise<StoredObject | null> {
      const response = await client.fetch(objectUrl(key), { method: "HEAD" });
      if (response.status === 404) return null;
      await expectOk(response, "HEAD");
      return { size: Number(response.headers.get("content-length") ?? 0) };
    },

    async get(key: string): Promise<Buffer | null> {
      const response = await client.fetch(objectUrl(key), { method: "GET" });
      if (response.status === 404) return null;
      await expectOk(response, "GET");
      return Buffer.from(await response.arrayBuffer());
    },

    async put(key: string, body: Buffer, contentType: string): Promise<void> {
      const response = await sendPut(objectUrl(key), new Uint8Array(body), contentType);
      await expectOk(response, "PUT");
    },

    async delete(key: string): Promise<void> {
      const response = await client.fetch(objectUrl(key), { method: "DELETE" });
      await expectOk(response, "DELETE", [404]);
    },
  };
}
