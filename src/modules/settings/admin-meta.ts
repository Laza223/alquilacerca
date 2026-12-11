/**
 * Cómo se muestra y se cuida cada clave de `app_settings` en admin (P-79): título, tema, unidad
 * y chequeos de coherencia entre claves. Acá no hay valores de umbral: solo cómo se leen.
 * Pura (sin base ni Next), para usarla igual en el servidor y en el navegador.
 */
import { settingDefinitions, type SettingKey, type SettingValue } from "./definitions";
import {
  BYTES_PER_MB,
  formatNumber,
  inferControl,
  validateWithSchema,
  type SettingControl,
} from "./schema-introspect";

export type SettingUnit =
  | { kind: "plain" }
  | { kind: "count"; one: string; many: string }
  | { kind: "per"; per: "hora" | "día" }
  | { kind: "duration"; unit: "minutes" | "hours" | "days" }
  | { kind: "bytes" }
  | { kind: "percent" }
  | { kind: "times" }
  | { kind: "words" }
  | { kind: "window"; one: string; many: string };

export type SettingGroupId =
  | "publication"
  | "photos"
  | "moderation"
  | "reports"
  | "contact"
  | "access"
  | "founder"
  | "emails"
  | "search"
  | "other";

export const SETTING_GROUPS: readonly { id: SettingGroupId; title: string; description: string }[] =
  [
    {
      id: "publication",
      title: "Publicación y borradores",
      description: "Cuántos avisos puede tener un dueño y qué pasa con los borradores.",
    },
    {
      id: "photos",
      title: "Fotos",
      description: "Cuántas fotos y qué tan pesadas pueden ser.",
    },
    {
      id: "moderation",
      title: "Revisión de avisos",
      description: "Qué manda un aviso a revisión antes de cobrar y en cuánto se responde.",
    },
    {
      id: "reports",
      title: "Reportes",
      description: "Cuánto pesa cada reporte y cuándo un aviso se oculta solo.",
    },
    {
      id: "contact",
      title: "Contacto con dueños",
      description: "Límites de contactos por persona.",
    },
    {
      id: "access",
      title: "Ingreso y arrepentimiento",
      description: "Límites de pedidos de código, de intentos de ingreso y de arrepentimiento.",
    },
    {
      id: "founder",
      title: "Cupo fundador",
      description: "Cuánto tiempo se guarda un cupo mientras alguien paga o espera la revisión.",
    },
    {
      id: "emails",
      title: "Emails y alertas",
      description: "Alertas guardadas, recordatorios al dueño y enlaces de un toque de los emails.",
    },
    {
      id: "search",
      title: "Buscador y direcciones",
      description: "Qué páginas de zona se indexan.",
    },
    { id: "other", title: "Otras", description: "Claves que todavía no tienen un tema asignado." },
  ];

export type SettingMeta = {
  label: string;
  group: SettingGroupId;
  unit: SettingUnit;
  /** Explicación para admin cuando la de `definitions.ts` es técnica o repite el título. */
  help?: string;
};

const count = (one: string, many: string): SettingUnit => ({ kind: "count", one, many });

const META: Partial<Record<SettingKey, SettingMeta>> = {
  max_active_listings_per_owner: {
    label: "Avisos activos por dueño",
    group: "publication",
    unit: count("aviso", "avisos"),
  },
  max_drafts_per_device_day: {
    label: "Borradores por dispositivo",
    group: "publication",
    unit: { kind: "per", per: "día" },
  },
  draft_retention_days: {
    label: "Vida de un borrador sin actividad",
    group: "publication",
    unit: { kind: "duration", unit: "days" },
  },
  draft_reminder_hours: {
    label: "Recordatorios de borrador",
    group: "publication",
    unit: { kind: "duration", unit: "hours" },
  },
  max_photos_per_listing: {
    help: "Cuántas fotos puede subir un dueño en cada aviso.",
    label: "Fotos por aviso",
    group: "photos",
    unit: count("foto", "fotos"),
  },
  max_photo_bytes: {
    help: "Lo máximo que puede pesar una foto después de que el celular la achica.",
    label: "Peso máximo de una foto (comprimida)",
    group: "photos",
    unit: { kind: "bytes" },
  },
  max_original_photo_bytes: {
    help: "Lo máximo que puede pesar una foto cuando el celular no la pudo achicar y se sube tal cual.",
    label: "Peso máximo de una foto original",
    group: "photos",
    unit: { kind: "bytes" },
  },
  pending_photo_ttl_hours: {
    label: "Foto sin confirmar",
    group: "photos",
    unit: { kind: "duration", unit: "hours" },
  },
  broker_keywords: {
    label: "Palabras de inmobiliaria",
    group: "moderation",
    unit: { kind: "words" },
  },
  price_outlier_ratio: {
    label: "Precio sospechosamente bajo",
    group: "moderation",
    unit: { kind: "percent" },
  },
  price_outlier_min_sample: {
    label: "Avisos para comparar el precio",
    group: "moderation",
    unit: count("aviso", "avisos"),
  },
  review_target_hours: {
    label: "Plazo de respuesta de una revisión",
    group: "moderation",
    unit: { kind: "duration", unit: "hours" },
  },
  report_hide_threshold: {
    label: "Peso de reportes que oculta un aviso",
    group: "reports",
    unit: count("punto", "puntos"),
  },
  report_new_account_days: {
    label: "Antigüedad para que un reporte pese completo",
    group: "reports",
    unit: { kind: "duration", unit: "days" },
  },
  report_scam_weight: {
    label: "Peso de un reporte por estafa",
    group: "reports",
    unit: { kind: "times" },
  },
  report_new_account_weight: {
    help: "Cuánto pesa el reporte de una cuenta recién creada, comparado con uno común. «Antigüedad para que un reporte pese completo» dice desde cuándo deja de ser nueva.",
    label: "Peso del reporte de una cuenta nueva",
    group: "reports",
    unit: { kind: "percent" },
  },
  report_dismissed_limit: {
    label: "Reportes descartados antes de dejar de contar",
    group: "reports",
    unit: count("reporte", "reportes"),
  },
  contact_limit_hour: {
    label: "Contactos por persona, por hora",
    group: "contact",
    unit: { kind: "per", per: "hora" },
  },
  contact_limit_day: {
    label: "Contactos por persona, por día",
    group: "contact",
    unit: { kind: "per", per: "día" },
  },
  contact_anomaly_threshold: {
    help: "Si una persona contacta esta cantidad de avisos distintos en 24 horas, su cuenta queda marcada para que la mires en Usuarios.",
    label: "Contactos raros en 24 horas",
    group: "contact",
    unit: count("aviso distinto", "avisos distintos"),
  },
  otp_limit_email: {
    label: "Códigos de acceso por email",
    group: "access",
    unit: { kind: "window", one: "pedido", many: "pedidos" },
  },
  otp_limit_device: {
    label: "Códigos de acceso por dispositivo",
    group: "access",
    unit: { kind: "window", one: "pedido", many: "pedidos" },
  },
  login_limit_ip: {
    label: "Intentos de ingreso por IP",
    group: "access",
    unit: { kind: "window", one: "intento", many: "intentos" },
  },
  withdrawal_limit_ip: {
    label: "Arrepentimientos por dispositivo",
    group: "access",
    unit: { kind: "window", one: "pedido", many: "pedidos" },
  },
  withdrawal_limit_email: {
    label: "Arrepentimientos por email",
    group: "access",
    unit: { kind: "window", one: "pedido", many: "pedidos" },
  },
  founder_checkout_minutes: {
    label: "Reserva de cupo al ir a pagar",
    group: "founder",
    unit: { kind: "duration", unit: "minutes" },
  },
  founder_review_hold_days: {
    label: "Cupo guardado durante la revisión",
    group: "founder",
    unit: { kind: "duration", unit: "days" },
  },
  founder_post_approval_hours: {
    label: "Cupo guardado después de aprobar",
    group: "founder",
    unit: { kind: "duration", unit: "hours" },
  },
  max_saved_searches_per_user: {
    label: "Búsquedas guardadas por cuenta",
    group: "emails",
    unit: count("búsqueda", "búsquedas"),
  },
  action_token_days: {
    label: "Vida de los enlaces de un toque",
    group: "emails",
    unit: { kind: "duration", unit: "days" },
  },
  rented_checkin_days: {
    label: "Cada cuánto preguntar «¿Ya lo alquilaste?»",
    group: "emails",
    unit: { kind: "duration", unit: "days" },
  },
  expiry_reminder_days: {
    label: "Recordatorio antes de vencer",
    group: "emails",
    unit: { kind: "duration", unit: "days" },
  },
  edit_pin_review_meters: {
    label: "Cuánto puede moverse el pin sin revisión",
    group: "moderation",
    unit: count("metro", "metros"),
  },
  min_listings_to_index: {
    label: "Avisos para indexar una zona",
    group: "search",
    unit: count("aviso", "avisos"),
  },
};

const FALLBACK_UNIT: SettingUnit = { kind: "plain" };

export function settingMeta(key: SettingKey): SettingMeta {
  // Una clave nueva en `definitions.ts` puede llegar antes que su ficha: se muestra igual, en
  // "Otras", con la clave como título. Una prueba avisa si alguna quedó sin ficha.
  return META[key] ?? { label: key, group: "other", unit: FALLBACK_UNIT };
}

/** Control de edición de una clave, deducido de su esquema. */
export function controlForKey(key: SettingKey): SettingControl {
  const unit = settingMeta(key).unit;
  return inferControl(settingDefinitions[key].schema, { bytes: unit.kind === "bytes" });
}

// --- Mostrar un valor -------------------------------------------------------------------------

function pluralize(value: number, one: string, many: string): string {
  return `${formatNumber(value)} ${value === 1 ? one : many}`;
}

function durationText(value: number, unit: "minutes" | "hours" | "days"): string {
  if (unit === "minutes") return pluralize(value, "minuto", "minutos");
  if (unit === "hours") return pluralize(value, "hora", "horas");
  return pluralize(value, "día", "días");
}

/** Minutos de una ventana, en la unidad más natural ("cada 15 minutos", "cada hora"). */
function windowText(minutes: number): string {
  if (minutes % 1440 === 0) return minutes === 1440 ? "día" : `${minutes / 1440} días`;
  if (minutes % 60 === 0) return minutes === 60 ? "hora" : `${minutes / 60} horas`;
  return minutes === 1 ? "minuto" : `${formatNumber(minutes)} minutos`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** El valor como se lee en pantalla: "5 MB", "3 por hora", "5 pedidos cada 15 minutos". */
export function formatSettingValue(unit: SettingUnit, value: unknown): string {
  if (typeof value === "number") {
    switch (unit.kind) {
      case "bytes":
        return `${formatNumber(value / BYTES_PER_MB)} MB`;
      case "percent":
        return `${formatNumber(value * 100)} %`;
      case "count":
        return pluralize(value, unit.one, unit.many);
      case "per":
        return `${formatNumber(value)} por ${unit.per}`;
      case "duration":
        return durationText(value, unit.unit);
      case "times":
        return `${formatNumber(value)} ${value === 1 ? "vez" : "veces"}`;
      default:
        return formatNumber(value);
    }
  }
  if (Array.isArray(value)) {
    if (unit.kind === "words") {
      return value.length === 0 ? "Sin palabras" : value.map(String).join(", ");
    }
    if (unit.kind === "duration" && value.every((item) => typeof item === "number")) {
      const numbers = value.map((item) => formatNumber(Number(item)));
      const word = durationText(2, unit.unit).split(" ")[1] ?? "";
      return `${numbers.join(", ")} ${word}`;
    }
    return value.map(String).join(", ");
  }
  if (isRecord(value) && typeof value.max === "number" && typeof value.windowMinutes === "number") {
    const noun = unit.kind === "window" ? (value.max === 1 ? unit.one : unit.many) : "";
    return `${formatNumber(value.max)}${noun ? ` ${noun}` : ""} cada ${windowText(value.windowMinutes)}`;
  }
  if (typeof value === "boolean") return value ? "Sí" : "No";
  if (typeof value === "string") return value;
  return JSON.stringify(value);
}

/** Rótulo de la unidad en que se escribe el número: "en MB", "en horas", "por día". */
export function inputUnitLabel(unit: SettingUnit): string | null {
  switch (unit.kind) {
    case "bytes":
      return "en MB";
    case "percent":
      return "en %";
    case "duration":
      return unit.unit === "minutes"
        ? "en minutos"
        : unit.unit === "hours"
          ? "en horas"
          : "en días";
    case "per":
      return `por ${unit.per}`;
    case "count":
      return `en ${unit.many}`;
    case "times":
      return "en veces";
    default:
      return null;
  }
}

// --- Cambios grandes --------------------------------------------------------------------------

export type ChangeSeverity = "zero" | "tenfold";

/** Número que resume un valor para comparar tamaños, o null si no se puede. */
function magnitudes(value: unknown): number[] | null {
  if (typeof value === "number") return [value];
  if (Array.isArray(value)) {
    if (value.length > 0 && value.every((item) => typeof item === "number")) {
      return [Math.max(...value.map(Number))];
    }
    return [value.length];
  }
  if (isRecord(value) && typeof value.max === "number" && typeof value.windowMinutes === "number") {
    return [value.max, value.windowMinutes];
  }
  return null;
}

/**
 * ¿El cambio es de 10 veces o más, o lleva algo a cero (o vacía una lista)? En cualquier
 * dirección. Pide una confirmación reforzada: un número mal tipeado puede trabar el sitio.
 */
export function changeSeverity(before: unknown, after: unknown): ChangeSeverity | null {
  const was = magnitudes(before);
  const now = magnitudes(after);
  if (!was || !now || was.length !== now.length) return null;
  let severity: ChangeSeverity | null = null;
  for (let index = 0; index < was.length; index += 1) {
    const from = was[index] ?? 0;
    const to = now[index] ?? 0;
    if (to === 0 && from !== 0) return "zero";
    if (from > 0 && to > 0 && (to / from >= 10 || from / to >= 10)) severity = "tenfold";
  }
  return severity;
}

// --- Coherencia entre claves ------------------------------------------------------------------

export type SettingsValues = { [K in SettingKey]?: SettingValue<K> };

type CoherenceRule = {
  id: string;
  /** Claves que mira. La regla corre solo si todas tienen valor y se cambió alguna. */
  keys: readonly SettingKey[];
  check: (values: SettingsValues) => string | null;
};

const HOURS_PER_DAY = 24;

export const COHERENCE_RULES: readonly CoherenceRule[] = [
  {
    id: "contact_hour_le_day",
    keys: ["contact_limit_hour", "contact_limit_day"],
    check: ({ contact_limit_hour: hour, contact_limit_day: day }) =>
      hour !== undefined && day !== undefined && hour > day
        ? `Los contactos por hora (${formatNumber(hour)}) no pueden ser más que los de por día (${formatNumber(day)}).`
        : null,
  },
  {
    id: "contact_anomaly_le_day",
    keys: ["contact_anomaly_threshold", "contact_limit_day"],
    check: ({ contact_anomaly_threshold: anomaly, contact_limit_day: day }) =>
      anomaly !== undefined && day !== undefined && anomaly > day
        ? `El aviso de contactos raros (${formatNumber(anomaly)}) es más alto que el límite por día (${formatNumber(day)}): nunca saltaría.`
        : null,
  },
  {
    id: "photo_le_original",
    keys: ["max_photo_bytes", "max_original_photo_bytes"],
    check: ({ max_photo_bytes: processed, max_original_photo_bytes: original }) =>
      processed !== undefined && original !== undefined && processed > original
        ? `La foto comprimida (${formatNumber(processed / BYTES_PER_MB)} MB) no puede pesar más que la original (${formatNumber(original / BYTES_PER_MB)} MB).`
        : null,
  },
  {
    id: "reminders_before_retention",
    keys: ["draft_reminder_hours", "draft_retention_days"],
    check: ({ draft_reminder_hours: reminders, draft_retention_days: days }) => {
      if (reminders === undefined || days === undefined) return null;
      const late = reminders.filter((hours) => hours >= days * HOURS_PER_DAY);
      return late.length > 0
        ? `Los recordatorios (${late.join(", ")} h) tienen que llegar antes de que el borrador se borre (${formatNumber(days)} ${days === 1 ? "día" : "días"}).`
        : null;
    },
  },
  {
    id: "reminders_ascending",
    keys: ["draft_reminder_hours"],
    check: ({ draft_reminder_hours: reminders }) => {
      if (reminders === undefined) return null;
      const ordered = reminders.every(
        (hours, index) => index === 0 || hours > (reminders[index - 1] ?? 0),
      );
      return ordered
        ? null
        : "Las horas de los recordatorios tienen que ir de menor a mayor, sin repetir.";
    },
  },
];

/**
 * Chequea el valor nuevo de una clave contra los demás valores cargados. Solo mira las reglas
 * que involucran esa clave y que tienen todos sus datos: lo que ya estaba mal en otra parte no
 * traba un cambio que no tiene que ver. Devuelve los mensajes (vacío si todo cierra).
 */
export function checkCoherence(changedKey: SettingKey, values: SettingsValues): string[] {
  const messages: string[] = [];
  for (const rule of COHERENCE_RULES) {
    if (!rule.keys.includes(changedKey)) continue;
    if (!rule.keys.every((key) => values[key] !== undefined)) continue;
    const message = rule.check(values);
    if (message) messages.push(message);
  }
  return messages;
}

// --- Validar ----------------------------------------------------------------------------------

export type SettingValidation = { ok: true; value: unknown } | { ok: false; message: string };

/** Valida un valor contra el esquema de su clave. El mensaje es para mostrar junto al campo. */
export function validateSettingValue(key: SettingKey, value: unknown): SettingValidation {
  return validateWithSchema(settingDefinitions[key].schema, controlForKey(key), value);
}
