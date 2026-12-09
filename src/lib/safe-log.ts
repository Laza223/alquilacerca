/**
 * Lo que se escribe en los registros del servidor (Vercel) pasa por acá: sin datos personales ni
 * tokens. Se instala una sola vez, en `register()` (`src/instrumentation.ts`), y así cubre tanto
 * nuestros `console.error` como los errores que nadie atrapa, que Next.js escribe solo.
 */
import { redactText } from "./redact";

/**
 * De un error se copian el mensaje, la pila, la causa y estos campos. El resto no: `params`,
 * `detail`, `where`, `input` y compañía repiten lo que la persona escribió.
 */
const ERROR_FIELDS = [
  "code",
  "digest",
  "severity",
  "schema",
  "table",
  "column",
  "constraint",
  "routine",
  "errno",
  "syscall",
  "status",
  "statusCode",
];

/** Campos de un objeto suelto que no se escriben, valgan lo que valgan. */
const PRIVATE_KEY =
  /^(?:to|otp|params|parameters|detail|hint|where|query|internalQuery|input|body|headers|cookie|authorization|lat|lng|latitude|longitude|location|point)$|email|phone|whatsapp|dni|street|address|token|secret|password|api_?key|(?:exact|public)_?(?:point|location)/i;

const STACK_FRAME = /^\s+at .*(?::\d+:\d+\)?|\(native\)|\(<anonymous>\)|\(index \d+\))$/;

const MAX_DEPTH = 6;

/**
 * Tope por texto. Con textos enormes las expresiones de `redactText` tardan segundos, y desde afuera
 * se puede hacer registrar lo que sea (Better Auth anota la dirección de retorno que le manden).
 */
const MAX_TEXT = 20_000;

/** Credenciales que `redactText` no busca. */
const CREDENTIALS: [RegExp, string][] = [
  [/\bBearer\s+[\w.~+/=-]+/gi, "Bearer [redacted]"],
  // Usuario y contraseña adentro de una dirección (`postgres://usuario:clave@…`).
  [/(:\/\/)[^\s/?#@:]*:[^\s/?#@]*@/g, "$1[redacted]@"],
];

type Seen = Map<object, unknown>;

function truncate(text: string): string {
  if (text.length <= MAX_TEXT) return text;
  const head = text.slice(0, MAX_TEXT);
  // Se corta entre palabras: un email o un token partido al medio ya no se reconoce.
  const end = Math.max(head.lastIndexOf(" "), head.lastIndexOf("\n"), 0);
  return `${head.slice(0, end)} […cortado]`;
}

/** Todo texto que se escribe pasa por acá. */
function safeText(text: string): string {
  const withoutCredentials = CREDENTIALS.reduce(
    (result, [pattern, replacement]) => result.replace(pattern, replacement),
    truncate(text),
  );
  return redactText(withoutCredentials);
}

/** Las líneas `at …`. La pila repite el mensaje al principio, y ahí no hay que mirar. */
function stackFrames(error: Error, original: string): string {
  const stack = error.stack ?? "";
  const start = original ? stack.indexOf(original) : -1;
  const rest = start === -1 ? stack : stack.slice(start + original.length);
  return rest
    .split("\n")
    .filter((line) => STACK_FRAME.test(line))
    .map((line) => `\n${line}`)
    .join("");
}

/** Postgres suele repetir entre comillas el valor que rechazó (`…: "<valor>"`). */
function safeMessage(error: Error, original: string): string {
  const message = safeText(original);
  return "severity" in error ? message.replace(/: "[\s\S]*"/, ': "[redacted]"') : message;
}

function cleanError(error: Error, seen: Seen, depth: number): Error {
  // Hay librerías que dejan el mensaje sin definir.
  const original = typeof error.message === "string" ? error.message : "";
  const message = safeMessage(error, original);
  const copy = new Error(message);
  seen.set(error, copy);
  const hidden = (key: string, value: unknown) =>
    Object.defineProperty(copy, key, { value, configurable: true, writable: true });
  if (error.name !== copy.name) hidden("name", error.name);
  copy.stack = `${error.name}: ${message}${stackFrames(error, original)}`;
  if (error.cause !== undefined) hidden("cause", clean(error.cause, seen, depth + 1));
  if (error instanceof AggregateError) hidden("errors", clean(error.errors, seen, depth + 1));
  for (const field of ERROR_FIELDS) {
    const value: unknown = Reflect.get(error, field);
    if (typeof value === "string") Reflect.set(copy, field, safeText(value));
    if (typeof value === "number") Reflect.set(copy, field, value);
  }
  return copy;
}

function clean(value: unknown, seen: Seen, depth: number): unknown {
  if (typeof value === "string") return safeText(value);
  if (typeof value !== "object" || value === null || value instanceof Date) return value;
  const done = seen.get(value);
  if (done !== undefined) return done;
  if (value instanceof Error) return cleanError(value, seen, depth);
  if (value instanceof URL) return safeText(value.href);
  if (ArrayBuffer.isView(value) || value instanceof ArrayBuffer) return "[binary]";
  if (depth >= MAX_DEPTH) return "[…]";
  if (Array.isArray(value)) {
    const list: unknown[] = [];
    seen.set(value, list);
    for (const item of value) list.push(clean(item, seen, depth + 1));
    return list;
  }
  const copy: Record<string, unknown> = {};
  seen.set(value, copy);
  for (const [key, item] of Object.entries(value)) {
    copy[safeText(key)] = PRIVATE_KEY.test(key) ? "[redacted]" : clean(item, seen, depth + 1);
  }
  return copy;
}

/** Copia de `value` apta para escribir. No modifica el original. */
export function cleanForLog(value: unknown): unknown {
  try {
    return clean(value, new Map(), 0);
  } catch {
    // Ante la duda, no se escribe.
    return "[no se pudo limpiar]";
  }
}

const METHODS = ["debug", "error", "info", "log", "trace", "warn"] as const;

/** Hace que todo lo que se escriba en la consola pase por `cleanForLog`. */
export function installSafeConsole(): void {
  for (const method of METHODS) {
    const write = console[method].bind(console);
    console[method] = (...args: unknown[]) => write(...args.map(cleanForLog));
  }
}
