/** `%texto%` para `ilike`, con los comodines del texto escapados (se busca lo que se escribió). */
export function containsPattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}
