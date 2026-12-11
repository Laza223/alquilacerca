/**
 * Qué control de edición le toca a cada clave de `app_settings`, deducido del esquema de zod
 * (`z.toJSONSchema`). Así una clave nueva en `definitions.ts` aparece en admin con el control
 * correcto sin tocar la pantalla. Lo que no se reconoce cae en `fallback` (texto validado igual
 * con el esquema): es el último recurso, y una prueba avisa si alguna clave real llega ahí.
 *
 * Sin dependencias de base ni de Next: lo usan la pantalla (en el navegador) y el módulo.
 */
import { z } from "zod";

export type Bounds = {
  min: number | null;
  max: number | null;
  minExclusive: boolean;
  maxExclusive: boolean;
};

/** Control de edición. Los límites de `percent` van como proporción (0 a 1), los de `bytes` en bytes. */
export type SettingControl =
  | { kind: "integer"; bounds: Bounds }
  | { kind: "decimal"; bounds: Bounds }
  | { kind: "percent"; bounds: Bounds }
  | { kind: "bytes"; bounds: Bounds }
  | { kind: "text_list"; minItems: number }
  | { kind: "number_list"; item: Bounds; minItems: number }
  | { kind: "rate_window"; max: Bounds; windowMinutes: Bounds }
  | { kind: "boolean" }
  | { kind: "text"; minLength: number; maxLength: number | null }
  | { kind: "fallback" };

/** Un megabyte son un millón de bytes. */
export const BYTES_PER_MB = 1_000_000;

type Json = Record<string, unknown>;

function isJson(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function num(node: Json, key: string): number | null {
  const value = node[key];
  return typeof value === "number" ? value : null;
}

/** Zod marca los enteros con los topes de `Number.MAX_SAFE_INTEGER`: no son límites de negocio. */
function boundsOf(node: Json): Bounds {
  const rawMin = num(node, "minimum");
  const rawExclusiveMin = num(node, "exclusiveMinimum");
  const rawMax = num(node, "maximum");
  const rawExclusiveMax = num(node, "exclusiveMaximum");
  const min = rawExclusiveMin ?? rawMin;
  const max = rawExclusiveMax ?? rawMax;
  const safe = Number.MAX_SAFE_INTEGER;
  return {
    min: min !== null && min > -safe ? min : null,
    max: max !== null && max < safe ? max : null,
    minExclusive: rawExclusiveMin !== null,
    maxExclusive: rawExclusiveMax !== null,
  };
}

function inferFromNode(node: Json, hint: { bytes?: boolean }): SettingControl {
  const type = node.type;
  if (type === "integer") {
    return hint.bytes
      ? { kind: "bytes", bounds: boundsOf(node) }
      : { kind: "integer", bounds: boundsOf(node) };
  }
  if (type === "number") {
    const bounds = boundsOf(node);
    if (hint.bytes) return { kind: "bytes", bounds };
    const isRatio =
      bounds.min !== null && bounds.min >= 0 && bounds.max !== null && bounds.max <= 1;
    return isRatio ? { kind: "percent", bounds } : { kind: "decimal", bounds };
  }
  if (type === "boolean") return { kind: "boolean" };
  if (type === "string" && node.enum === undefined && node.pattern === undefined) {
    return {
      kind: "text",
      minLength: num(node, "minLength") ?? 0,
      maxLength: num(node, "maxLength"),
    };
  }
  if (type === "array" && isJson(node.items)) {
    const minItems = num(node, "minItems") ?? 0;
    if (node.items.type === "string" && node.items.enum === undefined) {
      return { kind: "text_list", minItems };
    }
    if (node.items.type === "integer") {
      return { kind: "number_list", item: boundsOf(node.items), minItems };
    }
    return { kind: "fallback" };
  }
  if (type === "object" && isJson(node.properties)) {
    const { max, windowMinutes } = node.properties;
    if (
      Object.keys(node.properties).length === 2 &&
      isJson(max) &&
      max.type === "integer" &&
      isJson(windowMinutes) &&
      windowMinutes.type === "integer"
    ) {
      return { kind: "rate_window", max: boundsOf(max), windowMinutes: boundsOf(windowMinutes) };
    }
  }
  return { kind: "fallback" };
}

/** Deduce el control de un esquema. `hint.bytes`: el número es un tamaño que se edita en MB. */
export function inferControl(schema: z.ZodType, hint: { bytes?: boolean } = {}): SettingControl {
  const json: unknown = z.toJSONSchema(schema, { unrepresentable: "any" });
  return isJson(json) ? inferFromNode(json, hint) : { kind: "fallback" };
}

// --- Números en pantalla ----------------------------------------------------------------------

const numberFormat = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });

/** "1.500", "2,5". Para mostrar, no para editar. */
export function formatNumber(value: number): string {
  return numberFormat.format(value);
}

/** Para el campo de edición: sin separador de miles, coma decimal. */
function plainNumber(value: number): string {
  return String(Number(value.toFixed(6))).replace(".", ",");
}

/** "5", "2,5", "2.5" → número. Cualquier otra cosa → null. */
export function parseNumberText(text: string): number | null {
  const clean = text.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(clean)) return null;
  return Number(clean);
}

function scaleBounds(bounds: Bounds, factor: number): Bounds {
  return {
    ...bounds,
    min: bounds.min === null ? null : bounds.min * factor,
    max: bounds.max === null ? null : bounds.max * factor,
  };
}

function boundsText(bounds: Bounds): string {
  const lower =
    bounds.min === null
      ? null
      : bounds.minExclusive
        ? `mayor que ${formatNumber(bounds.min)}`
        : `${formatNumber(bounds.min)} o más`;
  const upper =
    bounds.max === null
      ? null
      : bounds.maxExclusive
        ? `menor que ${formatNumber(bounds.max)}`
        : `${formatNumber(bounds.max)} o menos`;
  return [lower, upper].filter(Boolean).join(" y ");
}

/** Qué se le pide al usuario cuando el valor no pasa el esquema. */
export function constraintMessage(control: SettingControl): string {
  switch (control.kind) {
    case "integer":
      return withBounds("Ingresá un número entero", control.bounds);
    case "decimal":
      return withBounds("Ingresá un número", control.bounds);
    case "percent":
      return withBounds("Ingresá un porcentaje", scaleBounds(control.bounds, 100));
    case "bytes":
      return withBounds("Ingresá un tamaño en MB", scaleBounds(control.bounds, 1 / BYTES_PER_MB));
    case "text_list":
      return control.minItems > 0
        ? `Cargá al menos ${control.minItems} ${control.minItems === 1 ? "valor" : "valores"}.`
        : "Revisá la lista.";
    case "number_list":
      return `Ingresá números enteros${boundsText(control.item) ? `, cada uno ${boundsText(control.item)}` : ""}${
        control.minItems > 0 ? ` (al menos ${control.minItems})` : ""
      }.`;
    case "rate_window":
      return "Completá la cantidad máxima y los minutos de la ventana, los dos con números enteros mayores que 0.";
    case "boolean":
      return "Elegí sí o no.";
    case "text":
      return "Revisá el texto.";
    case "fallback":
      return "Revisá el valor.";
  }
}

function withBounds(prefix: string, bounds: Bounds): string {
  const text = boundsText(bounds);
  return text ? `${prefix} ${text}.` : `${prefix}.`;
}

// --- Borrador de edición ----------------------------------------------------------------------

/** Lo que se escribe en el formulario. `second` solo lo usa `rate_window`. */
export type SettingDraft = { main: string; second: string };

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isNumberArray(value: unknown): value is number[] {
  return Array.isArray(value) && value.every((item) => typeof item === "number");
}

export function draftFromValue(control: SettingControl, value: unknown): SettingDraft {
  const empty: SettingDraft = { main: "", second: "" };
  if (value === null || value === undefined) return empty;
  switch (control.kind) {
    case "integer":
    case "decimal":
      return typeof value === "number" ? { main: plainNumber(value), second: "" } : empty;
    case "percent":
      return typeof value === "number" ? { main: plainNumber(value * 100), second: "" } : empty;
    case "bytes":
      return typeof value === "number"
        ? { main: plainNumber(value / BYTES_PER_MB), second: "" }
        : empty;
    case "text_list":
      return isStringArray(value) ? { main: value.join("\n"), second: "" } : empty;
    case "number_list":
      return isNumberArray(value) ? { main: value.join(", "), second: "" } : empty;
    case "rate_window":
      return isJson(value) &&
        typeof value.max === "number" &&
        typeof value.windowMinutes === "number"
        ? { main: String(value.max), second: String(value.windowMinutes) }
        : empty;
    case "boolean":
      return { main: value === true ? "true" : "false", second: "" };
    case "text":
      return typeof value === "string" ? { main: value, second: "" } : empty;
    case "fallback":
      return { main: JSON.stringify(value), second: "" };
  }
}

export type DraftResult = { ok: true; value: unknown } | { ok: false; message: string };

function badNumber(example: string): DraftResult {
  return { ok: false, message: `Escribí un número, por ejemplo ${example}.` };
}

/** Pasa lo escrito al valor que se guarda (MB → bytes, % → proporción). No mira los límites. */
export function valueFromDraft(control: SettingControl, draft: SettingDraft): DraftResult {
  switch (control.kind) {
    case "integer":
    case "decimal": {
      const value = parseNumberText(draft.main);
      return value === null ? badNumber("5") : { ok: true, value };
    }
    case "percent": {
      const value = parseNumberText(draft.main);
      return value === null
        ? badNumber("50")
        : { ok: true, value: Number((value / 100).toFixed(6)) };
    }
    case "bytes": {
      const value = parseNumberText(draft.main);
      return value === null
        ? badNumber("5")
        : { ok: true, value: Math.round(value * BYTES_PER_MB) };
    }
    case "text_list": {
      const items = draft.main
        .split(/[\n,]/)
        .map((item) => item.trim())
        .filter(Boolean);
      return { ok: true, value: [...new Set(items)] };
    }
    case "number_list": {
      const parts = draft.main.split(/[\s,;]+/).filter(Boolean);
      const numbers = parts.map(parseNumberText);
      if (numbers.some((item) => item === null)) {
        return { ok: false, message: "Escribí solo números, separados por coma." };
      }
      return { ok: true, value: numbers };
    }
    case "rate_window": {
      const max = parseNumberText(draft.main);
      const windowMinutes = parseNumberText(draft.second);
      if (max === null || windowMinutes === null) {
        return { ok: false, message: "Completá los dos números." };
      }
      return { ok: true, value: { max, windowMinutes } };
    }
    case "boolean":
      return { ok: true, value: draft.main === "true" };
    case "text":
      return { ok: true, value: draft.main.trim() };
    case "fallback":
      try {
        return { ok: true, value: JSON.parse(draft.main) as unknown };
      } catch {
        return { ok: false, message: "El valor no tiene un formato válido." };
      }
  }
}

/** ¿Cabe el valor en el esquema? Si no, el mensaje en criollo para mostrar junto al campo. */
export function validateWithSchema(
  schema: z.ZodType,
  control: SettingControl,
  value: unknown,
): { ok: true; value: unknown } | { ok: false; message: string } {
  const result = schema.safeParse(value);
  return result.success
    ? { ok: true, value: result.data }
    : { ok: false, message: constraintMessage(control) };
}
