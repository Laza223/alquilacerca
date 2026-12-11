/**
 * CSV para abrir con Excel en castellano: separador `;`, saltos `\r\n` y marca BOM para que tome
 * los acentos. Las celdas que empiezan con `=`, `+`, `-`, `@`, tabulación o retorno se escriben
 * con un apóstrofo adelante, así una planilla no las ejecuta como fórmula (inyección de fórmulas).
 */
const FORMULA_START = /^[=+\-@\t\r]/;

export type CsvCell = string | number | boolean | null | undefined;

export function csvCell(value: CsvCell): string {
  if (value === null || value === undefined) return "";
  let text = typeof value === "boolean" ? (value ? "sí" : "no") : String(value);
  if (typeof value === "string" && FORMULA_START.test(text)) text = `'${text}`;
  return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(headers: readonly string[], rows: readonly (readonly CsvCell[])[]): string {
  const lines = [headers, ...rows].map((row) => row.map(csvCell).join(";"));
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
