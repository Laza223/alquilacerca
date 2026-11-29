/**
 * Motivos de un reporte, en el orden en que se muestran (P-61). Sin dependencias del servidor:
 * lo usa también la hoja de reporte.
 */
export const REPORT_REASONS = [
  "broker",
  "charges_commission",
  "scam",
  "already_rented",
  "wrong_info",
  "other",
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number];

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  broker: "Es una inmobiliaria",
  charges_commission: "Me quieren cobrar comisión",
  scam: "Parece una estafa",
  already_rented: "Ya está alquilado",
  wrong_info: "Datos incorrectos",
  other: "Otro motivo",
};

export const REPORT_COMMENT_MAX = 500;
