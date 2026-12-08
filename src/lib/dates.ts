/**
 * Fechas: se guardan en UTC y el "día" se calcula en hora de Buenos Aires.
 */
export const APP_TIME_ZONE = "America/Argentina/Buenos_Aires";

const MONTHS = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
] as const;

type ZonedParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

const partsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: APP_TIME_ZONE,
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  second: "numeric",
  hourCycle: "h23",
});

function zonedParts(date: Date): ZonedParts {
  const parts: Record<string, string> = {};
  for (const part of partsFormatter.formatToParts(date)) parts[part.type] = part.value;
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

/** "2026-11-28": clave del día en Buenos Aires (para estadísticas diarias). */
export function dayKey(date: Date): string {
  const { year, month, day } = zonedParts(date);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Diferencia entre la hora de Buenos Aires y UTC en ese instante, en milisegundos. */
function offsetMs(date: Date): number {
  const p = zonedParts(date);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - (date.getTime() - date.getUTCMilliseconds());
}

/** Instante UTC en que empieza el día de Buenos Aires que contiene `date`. */
export function startOfDayBuenosAires(date: Date): Date {
  const { year, month, day } = zonedParts(date);
  const guess = new Date(Date.UTC(year, month - 1, day));
  return new Date(guess.getTime() - offsetMs(guess));
}

/** Instante UTC en que empieza el día siguiente (límite exclusivo del día). */
export function endOfDayBuenosAires(date: Date): Date {
  const start = startOfDayBuenosAires(date);
  return startOfDayBuenosAires(new Date(start.getTime() + 36 * 60 * 60 * 1000));
}

/** "28/11/2026". */
export function formatDate(date: Date): string {
  const { year, month, day } = zonedParts(date);
  return `${String(day).padStart(2, "0")}/${String(month).padStart(2, "0")}/${year}`;
}

/** "28 de noviembre". Con `withYear`: "28 de noviembre de 2026". */
export function formatDateLong(date: Date, options: { withYear?: boolean } = {}): string {
  const { year, month, day } = zonedParts(date);
  const text = `${day} de ${MONTHS[month - 1]}`;
  return options.withYear ? `${text} de ${year}` : text;
}

/** "14:05", en hora de Buenos Aires. */
export function formatTime(date: Date): string {
  const { hour, minute } = zonedParts(date);
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Número del día de Buenos Aires que contiene `date` (días desde 1970). */
function dayNumber(date: Date): number {
  const { year, month, day } = zonedParts(date);
  return Math.round(Date.UTC(year, month - 1, day) / DAY_MS);
}

/**
 * Días de calendario de Buenos Aires entre dos instantes: 0 si es el mismo día, 1 si `to` cae al
 * día siguiente, aunque los separen pocas horas. Negativo si `to` es anterior.
 */
export function calendarDaysBetween(from: Date, to: Date): number {
  return dayNumber(to) - dayNumber(from);
}

/**
 * Días que faltan hasta `target`, redondeando para arriba: con 1 hora por delante es 1 día; con
 * `target` ya pasado es 0. Es lo que se le muestra al dueño ("te quedan 3 días").
 */
export function daysUntil(target: Date, now: Date): number {
  return Math.max(0, Math.ceil((target.getTime() - now.getTime()) / DAY_MS));
}

/** "5 minutos", "1 hora": para los mensajes de espera. */
export function formatWait(seconds: number): string {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  if (minutes < 60) return minutes === 1 ? "1 minuto" : `${minutes} minutos`;
  const hours = Math.ceil(minutes / 60);
  return hours === 1 ? "1 hora" : `${hours} horas`;
}
