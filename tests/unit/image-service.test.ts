import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isCleanPhoto } from "@/modules/media/image-metadata";
import { IMAGE_WIDTHS } from "@/modules/media/image-rules";
import {
  CACHE_CONTROL,
  negotiateFormat,
  parseImagePath,
  serveImage,
  type ImageServiceDeps,
  type TransformOptions,
} from "@/modules/media/image-service";
import { imageUrl } from "@/modules/media/images";
import { InvalidImageError, sanitizePhoto } from "@/modules/media/sanitize";
import worker, { type Env } from "../../workers/images/index";

const BASE = "https://img.example.test";
const KEY = `photos/${randomUUID()}/${randomUUID()}`;

const picture = () => sharp({ create: { width: 64, height: 48, channels: 3, background: "#86a" } });

const bytes = (buffer: Buffer) => new Uint8Array(buffer);

const GPS = {
  IFD3: {
    GPSLatitudeRef: "S",
    GPSLatitude: "34/1 34/1 1234/100",
    GPSLongitudeRef: "W",
    GPSLongitude: "59/1 6/1 0/1",
  },
};

const XMP =
  '<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/">' +
  '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">' +
  '<rdf:Description rdf:about="" xmlns:exif="http://ns.adobe.com/exif/1.0/" ' +
  'exif:GPSLatitude="34,34.2S"/></rdf:RDF></x:xmpmeta><?xpacket end="w"?>';

/** Mete un segmento `APPn` justo después del comienzo del JPEG. */
function withSegment(jpeg: Buffer, marker: number, content: string): Buffer {
  const payload = Buffer.from(content, "latin1");
  const header = Buffer.from([0xff, marker, 0, payload.length + 2]);
  return Buffer.concat([jpeg.subarray(0, 2), header, payload, jpeg.subarray(2)]);
}

const IPTC = "Photoshop 3.0\u00008BIM\u0004\u0004\u0000\u0000\u0000\u0000\u0000\u0000";
const C2PA = "JP\u0000\u0001\u0000\u0000\u0000\u0001\u0000\u0000\u0000\u0010jumb";

describe("isCleanPhoto", () => {
  it("acepta un JPEG y un WebP sin metadatos", async () => {
    expect(isCleanPhoto(bytes(await picture().jpeg().toBuffer()))).toBe(true);
    expect(isCleanPhoto(bytes(await picture().jpeg({ progressive: true }).toBuffer()))).toBe(true);
    expect(isCleanPhoto(bytes(await picture().webp().toBuffer()))).toBe(true);
    expect(isCleanPhoto(bytes(await picture().webp({ lossless: true }).toBuffer()))).toBe(true);
  });

  it("acepta el perfil de color, que no dice dónde se sacó la foto", async () => {
    expect(isCleanPhoto(bytes(await picture().withIccProfile("p3").jpeg().toBuffer()))).toBe(true);
    expect(isCleanPhoto(bytes(await picture().withIccProfile("p3").webp().toBuffer()))).toBe(true);
  });

  it.each([
    ["JPEG con ubicación en EXIF", () => picture().withExif(GPS).jpeg().toBuffer()],
    ["JPEG con XMP", () => picture().withXmp(XMP).jpeg().toBuffer()],
    ["JPEG con IPTC", async () => withSegment(await picture().jpeg().toBuffer(), 0xed, IPTC)],
    ["JPEG con C2PA", async () => withSegment(await picture().jpeg().toBuffer(), 0xeb, C2PA)],
    ["WebP con ubicación en EXIF", () => picture().withExif(GPS).webp().toBuffer()],
    ["WebP con XMP", () => picture().withXmp(XMP).webp().toBuffer()],
  ])("rechaza un %s, y acepta lo que deja la limpieza del servidor", async (_, build) => {
    const original = await build();
    expect(isCleanPhoto(bytes(original))).toBe(false);

    const { rewritten } = await sanitizePhoto(original);
    expect(rewritten).not.toBeNull();
    expect(isCleanPhoto(bytes(rewritten!))).toBe(true);
  });

  it("lo que el servicio no serviría (basura después del WebP), la limpieza lo reescribe", async () => {
    const odd = Buffer.concat([await picture().webp().toBuffer(), Buffer.alloc(16, 0x41)]);
    expect(isCleanPhoto(bytes(odd))).toBe(false);

    const { rewritten } = await sanitizePhoto(odd);
    expect(rewritten).not.toBeNull();
    expect(isCleanPhoto(bytes(rewritten!))).toBe(true);
  });

  it.each([
    ["AVIF", () => picture().avif().toBuffer()],
    ["GIF", () => picture().gif().toBuffer()],
    ["TIFF", () => picture().tiff().toBuffer()],
    ["PNG", () => picture().png().toBuffer()],
  ])("el plan B acepta un %s y lo deja como JPEG limpio", async (_, build) => {
    const { rewritten, width, height } = await sanitizePhoto(await build());
    expect(rewritten).not.toBeNull();
    expect(isCleanPhoto(bytes(rewritten!))).toBe(true);
    expect((await sharp(rewritten!).metadata()).format).toBe("jpeg");
    expect([width, height]).toEqual([64, 48]);
  });

  it("rechaza un HEIC (el celular lo convierte antes) y un SVG", async () => {
    const heic = Buffer.from([0, 0, 0, 24, ...Buffer.from("ftypheic"), ...Buffer.alloc(12)]);
    await expect(sanitizePhoto(heic)).rejects.toThrow(InvalidImageError);
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>');
    await expect(sanitizePhoto(svg)).rejects.toThrow(InvalidImageError);
  });

  it("rechaza un PNG, un archivo que no es una foto y uno cortado", async () => {
    expect(isCleanPhoto(bytes(await picture().png().toBuffer()))).toBe(false);
    expect(isCleanPhoto(new TextEncoder().encode("<svg onload=alert(1)>"))).toBe(false);
    expect(isCleanPhoto(new Uint8Array())).toBe(false);
    expect(isCleanPhoto(bytes((await picture().jpeg().toBuffer()).subarray(0, 12)))).toBe(false);
    expect(isCleanPhoto(bytes((await picture().webp().toBuffer()).subarray(0, 24)))).toBe(false);
  });
});

describe("parseImagePath", () => {
  it("acepta las direcciones que arma el sitio, en todos los anchos permitidos", () => {
    for (const width of IMAGE_WIDTHS) {
      const { pathname } = new URL(imageUrl(KEY, width, BASE));
      expect(parseImagePath(pathname)).toEqual({ width, key: KEY });
    }
  });

  it.each([
    `/500/${KEY}`,
    `/1601/${KEY}`,
    `/0320/${KEY}`,
    `/320.0/${KEY}`,
    `/-320/${KEY}`,
    `/abc/${KEY}`,
    `/${KEY}`,
    "/320/demo/1001-1",
    "/320/photos/otra-cosa",
    `/320/${KEY}/extra`,
    `/320/otros/${KEY}`,
    `/320//${KEY}`,
    "/",
  ])("rechaza %s", (pathname) => {
    expect(parseImagePath(pathname)).toBeNull();
  });
});

describe("negotiateFormat", () => {
  it.each([
    ["image/avif,image/webp,image/apng,image/*,*/*;q=0.8", "image/avif"],
    ["image/webp,*/*", "image/webp"],
    ["IMAGE/WEBP; q=0.9", "image/webp"],
    ["image/avif;q=0,image/webp", "image/webp"],
    ["image/jpeg,image/png", "image/jpeg"],
    ["*/*", "image/jpeg"],
    ["", "image/jpeg"],
    [null, "image/jpeg"],
  ])("con %s elige %s", (accept, format) => {
    expect(negotiateFormat(accept)).toBe(format);
  });
});

async function setup(overrides: Partial<ImageServiceDeps> = {}) {
  const source = new Uint8Array(await picture().jpeg().toBuffer());
  const stored = new Map<string, Response>();
  const tasks: Promise<unknown>[] = [];
  const read = vi.fn(async (key: string) => (key === KEY ? source : null));
  const transform = vi.fn(
    async (_: Uint8Array, { width, format }: TransformOptions) =>
      new Response(`${width} ${format}`, {
        headers: { "Content-Type": format, "X-Extra": "no tiene que salir" },
      }),
  );
  const logError = vi.fn();
  const deps: ImageServiceDeps = {
    read,
    transform,
    cache: {
      match: async (request) => stored.get(request.url)?.clone(),
      put: async (request, response) => {
        stored.set(request.url, response);
      },
    },
    waitUntil: (task) => tasks.push(task),
    logError,
    ...overrides,
  };
  const get = async (path: string, init: RequestInit & { accept?: string } = {}) => {
    const headers = init.accept ? { accept: init.accept } : undefined;
    const response = await serveImage(new Request(`${BASE}${path}`, { ...init, headers }), deps);
    await Promise.all(tasks);
    return response;
  };
  return { get, read, transform, stored, logError, source };
}

describe("serveImage", () => {
  it("transforma la foto y la devuelve con caché larga", async () => {
    const { get, transform, source } = await setup();
    const response = await get(`/640/${KEY}`, { accept: "image/webp,*/*" });

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("640 image/webp");
    expect(Object.fromEntries(response.headers)).toEqual({
      "cache-control": CACHE_CONTROL,
      "content-type": "image/webp",
      vary: "Accept",
      "x-content-type-options": "nosniff",
    });
    expect(transform).toHaveBeenCalledWith(source, { width: 640, format: "image/webp" });
  });

  it("el segundo pedido sale de la caché, aunque cambie lo que viene después de `?`", async () => {
    const { get, read, transform, stored } = await setup();
    await get(`/640/${KEY}`, { accept: "image/webp" });
    const again = await get(`/640/${KEY}?x=123`, { accept: "image/webp,image/apng" });

    expect(await again.text()).toBe("640 image/webp");
    expect(again.headers.get("vary")).toBe("Accept");
    expect(read).toHaveBeenCalledTimes(1);
    expect(transform).toHaveBeenCalledTimes(1);
    expect([...stored.keys()]).toEqual([`${BASE}/640/${KEY}?format=webp`]);
  });

  it("guarda en caché cada formato y cada ancho por separado", async () => {
    const { get, stored } = await setup();
    await get(`/640/${KEY}`, { accept: "image/avif,image/webp" });
    await get(`/640/${KEY}`, { accept: "image/webp" });
    const jpeg = await get(`/640/${KEY}`);
    await get(`/960/${KEY}`);

    expect(jpeg.headers.get("content-type")).toBe("image/jpeg");
    expect(stored.size).toBe(4);
  });

  it("contesta HEAD sin cuerpo", async () => {
    const { get } = await setup();
    const response = await get(`/640/${KEY}`, { method: "HEAD" });

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/jpeg");
    expect(response.body).toBeNull();
  });

  it("rechaza un ancho fuera de la lista sin tocar el bucket", async () => {
    const { get, read, transform } = await setup();
    const response = await get(`/999/${KEY}`);

    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(read).not.toHaveBeenCalled();
    expect(transform).not.toHaveBeenCalled();
  });

  it("solo acepta GET y HEAD", async () => {
    const { get, read } = await setup();
    const response = await get(`/640/${KEY}`, { method: "DELETE" });

    expect(response.status).toBe(405);
    expect(response.headers.get("allow")).toBe("GET, HEAD");
    expect(read).not.toHaveBeenCalled();
  });

  it("da 404 sin guardar en caché si la foto no existe", async () => {
    const { get, stored, transform } = await setup();
    const response = await get(`/640/photos/${randomUUID()}/${randomUUID()}`);

    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(transform).not.toHaveBeenCalled();
    expect(stored.size).toBe(0);
  });

  it("responde 503 sin guardar en caché si el bucket falla", async () => {
    const { get, stored, transform, logError } = await setup({
      read: () => Promise.reject(new Error("R2 caído")),
    });
    const response = await get(`/640/${KEY}`);

    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(transform).not.toHaveBeenCalled();
    expect(stored.size).toBe(0);
    expect(logError).toHaveBeenCalledOnce();
  });

  it("no sirve una foto que todavía trae la ubicación", async () => {
    const original = new Uint8Array(await picture().withExif(GPS).jpeg().toBuffer());
    const { get, transform, stored, logError } = await setup({ read: async () => original });
    const response = await get(`/640/${KEY}`);

    expect(response.status).toBe(404);
    expect(transform).not.toHaveBeenCalled();
    expect(stored.size).toBe(0);
    expect(logError).toHaveBeenCalledOnce();
  });

  it.each([
    ["se rompe", () => Promise.reject(new Error("cupo agotado"))],
    ["responde un error", async () => new Response("error 9422", { status: 429 })],
    ["responde algo que no es una imagen", async () => new Response("hola")],
  ])(
    "si la transformación %s, no manda el original ni guarda el error",
    async (_, transform: ImageServiceDeps["transform"]) => {
      const { get, stored, logError } = await setup({ transform });
      const response = await get(`/640/${KEY}`);

      expect(response.status).toBe(503);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(response.body).toBeNull();
      expect(stored.size).toBe(0);
      expect(logError).toHaveBeenCalledOnce();
    },
  );

  it("responde la foto aunque la caché no la pueda guardar", async () => {
    const { get, logError } = await setup({
      cache: {
        match: async () => undefined,
        put: () => Promise.reject(new Error("caché llena")),
      },
    });
    const response = await get(`/640/${KEY}`);

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("640 image/jpeg");
    expect(logError).toHaveBeenCalledOnce();
  });
});

describe("Worker de imágenes", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("lee de R2, pide a Cloudflare Images el ancho sin agrandar y guarda en caché", async () => {
    const file = await picture().jpeg().toBuffer();
    const put = vi.fn(async () => {});
    vi.stubGlobal("caches", { default: { match: async () => undefined, put } });

    const calls: unknown[] = [];
    const env: Env = {
      PHOTOS: {
        get: async (key) => {
          calls.push(["get", key]);
          return { arrayBuffer: async () => new Uint8Array(file).buffer };
        },
      },
      IMAGES: {
        input: (stream) => ({
          transform: (options) => ({
            output: async (output) => {
              const received = Buffer.from(await new Response(stream).arrayBuffer());
              calls.push(["transform", options, output, received.equals(file)]);
              return {
                response: () =>
                  new Response("foto", { headers: { "Content-Type": output.format } }),
              };
            },
          }),
        }),
      },
    };
    const tasks: Promise<unknown>[] = [];
    const response = await worker.fetch(
      new Request(imageUrl(KEY, 1280, BASE), { headers: { accept: "image/avif" } }),
      env,
      { waitUntil: (task) => tasks.push(task) },
    );
    await Promise.all(tasks);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/avif");
    expect(calls).toEqual([
      ["get", KEY],
      [
        "transform",
        { width: 1280, fit: "scale-down" },
        { format: "image/avif", quality: 80, anim: false },
        true,
      ],
    ]);
    expect(put).toHaveBeenCalledOnce();
  });
});
