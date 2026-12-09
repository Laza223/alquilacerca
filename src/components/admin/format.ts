import { formatDate, formatTime } from "@/lib/dates";

/** "28/11/2026 14:05", en hora de Buenos Aires. */
export function formatDateTime(date: Date): string {
  return `${formatDate(date)} ${formatTime(date)}`;
}

/** Antigüedad de un caso: "40 min", "5 h", "3 días". */
export function formatAge(hours: number | null): string {
  if (hours === null) return "—";
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
  if (hours < 48) return `${Math.floor(hours)} h`;
  return `${Math.floor(hours / 24)} días`;
}

/** "+54 9 2323 11-1222" → se muestra como está guardado; vacío si no hay. */
export function orDash(value: string | null | undefined): string {
  return value && value.trim() ? value : "—";
}
