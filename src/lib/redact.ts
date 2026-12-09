/**
 * Saca datos personales y tokens de todo lo que se manda a terceros (PostHog y Sentry). Se aplica
 * al evento entero, no campo por campo: la misma dirección viaja repetida en muchas propiedades.
 * Corre en el navegador y en el servidor.
 *
 * Una ruta nueva con un token adentro se agrega en `TOKEN_PATH`.
 */

// La barra puede venir codificada una o dos veces (`/ingresar?volver=%2Fa%2F<token>`).
const SLASH = String.raw`(?:\/|%2F|%252F)`;

/** `/a/<token>` y `/publicar/retomar/<token>`. El nombre de la ruta (`[token]`) se deja como está. */
const TOKEN_PATH = new RegExp(
  String.raw`(${SLASH}(?:a|publicar${SLASH}retomar)${SLASH})[A-Za-z0-9_-]{8,}`,
  "gi",
);

const RULES: [RegExp, string][] = [
  [TOKEN_PATH, "$1[token]"],
  // El enlace de WhatsApp lleva el número en la dirección y el mensaje en la consulta.
  [/(wa\.me(?:\/|%2F))(?:\+|%2B)?\d+(?:\?[^\s"'<>]*)?/gi, "$1[phone]"],
  // Números argentinos sueltos, con formato internacional. Pegados a letras, puntos o guiones no:
  // serían parte de un identificador.
  [/(?<![A-Za-z0-9.-])(?:\+|%2B)?54\s?9?\d{10}(?![A-Za-z0-9])/g, "[phone]"],
  // Escritos con espacios o guiones, solo si empiezan con +54: sin eso se confunden con cualquier cosa.
  [/(?:\+|%2B)54[\s-]?(?:9[\s-]?)?\d{2,4}[\s-]?\d{3,4}[\s-]?\d{4}(?!\d)/g, "[phone]"],
  // Con cualquier letra (tilde, ñ) y apóstrofo: si no, se tapa media dirección o ninguna.
  // El `(?<!…)` hace que se pruebe una sola vez por palabra: sin él, un texto largo tarda segundos.
  [
    /(?<![\p{L}\p{M}\p{N}._%+'-])[\p{L}\p{M}\p{N}._%+'-]+(?:@|%40)(?!\d+x\.)[\p{L}\p{M}\p{N}-]+(?:\.[\p{L}\p{M}\p{N}-]+)*\.[\p{L}\p{M}]{2,}/gu,
    "[email]",
  ],
  [/((?:^|[?&])(?:token|code|state|email|phone|dni|whatsapp)=)[^&#\s"']+/gi, "$1[redacted]"],
  // Postgres repite el valor que no pudo leer. El nombre del tipo va con tope: sin él, un texto
  // largo y repetido tarda segundos.
  [/(invalid input (?:syntax|value) for [^:\n]{1,100}: )"[^"]*"/g, '$1"[redacted]"'],
  [/(out of range: )"[^"]*"/g, '$1"[redacted]"'],
  [/(value )"[^"]*"( is out of range)/g, '$1"[redacted]"$2'],
  // Sentry describe lo que se tocó con sus etiquetas, y alguna lleva el nombre de la persona.
  // Sin cierre se tapa hasta el final: no queda a la vista ni se recorre el texto dos veces.
  [/\[(aria-label|title|alt)="[\s\S]*?(?:"\]|$)/g, "[$1]"],
];

// Una dirección sola, con o sin el método adelante (`GET /api/zonas?q=…`).
const URL_WITH_QUERY = /^((?:[A-Z]+ )?(?:https?:\/\/|\/)[^\s?]*)\?[\s\S]*$/;
// La consulta cuando viaja suelta: `url.query`, `http.query`, `query_string`.
const QUERY_KEY = /(?:^|\.)query(?:_string)?$/;

type Options = {
  /** Corta la consulta entera de las direcciones: puede traer cualquier cosa que se haya escrito. */
  dropQueries?: boolean;
};

export function redactText(text: string): string {
  // Drizzle pega en el mensaje de error los valores de la consulta: DNI, teléfono, calle, punto.
  const safe = text.includes("Failed query:")
    ? text.replace(/(\nparams: )[\s\S]*/, "$1[redacted]")
    : text;
  return RULES.reduce(
    (result, [pattern, replacement]) => result.replace(pattern, replacement),
    safe,
  );
}

function walk(value: unknown, options: Options, seen: Map<object, unknown>): unknown {
  if (typeof value === "string") {
    return redactText(options.dropQueries ? value.replace(URL_WITH_QUERY, "$1") : value);
  }
  if (typeof value !== "object" || value === null || value instanceof Date) return value;
  const done = seen.get(value);
  if (done !== undefined) return done;
  if (Array.isArray(value)) {
    const list: unknown[] = [];
    seen.set(value, list);
    for (const item of value) list.push(walk(item, options, seen));
    return list;
  }
  const copy: Record<string, unknown> = {};
  seen.set(value, copy);
  for (const [key, item] of Object.entries(value)) {
    if (options.dropQueries && QUERY_KEY.test(key)) continue;
    // También las claves: PostHog arma algunas con la dirección de la página.
    copy[redactText(key)] = walk(item, options, seen);
  }
  return copy;
}

/** Copia de `value` con todos sus textos limpios. No modifica el original. */
export function redactDeep<T>(value: T, options: Options = {}): T {
  return walk(value, options, new Map()) as T;
}
