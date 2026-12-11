/**
 * El poco Markdown que usan los textos legales: títulos, párrafos, listas, tablas, citas,
 * negrita, enlaces y código. El contenido es nuestro (`src/content/`), no lo escribe nadie de
 * afuera.
 */
export type Inline =
  | { type: "text"; value: string }
  | { type: "code"; value: string }
  | { type: "strong"; children: Inline[] }
  | { type: "link"; href: string; children: Inline[] };

export type Block =
  | { type: "heading"; level: 2 | 3; id: string; text: Inline[] }
  | { type: "paragraph"; text: Inline[] }
  | { type: "list"; ordered: boolean; items: Inline[][] }
  | { type: "table"; head: Inline[][]; rows: Inline[][][] }
  | { type: "quote"; blocks: Block[] };

const INLINE = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)|`([^`]+)`/;

export function parseInline(text: string): Inline[] {
  const match = INLINE.exec(text);
  if (!match) return text ? [{ type: "text", value: text }] : [];
  const [whole, strong, label, href, code] = match;
  const node: Inline =
    strong !== undefined
      ? { type: "strong", children: parseInline(strong) }
      : label !== undefined && href !== undefined
        ? { type: "link", href, children: parseInline(label) }
        : { type: "code", value: code ?? "" };
  return [
    ...parseInline(text.slice(0, match.index)),
    node,
    ...parseInline(text.slice(match.index + whole.length)),
  ];
}

export function headingId(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const BULLET = /^- /;
const NUMBERED = /^\d+\. /;
const SPECIAL = /^(#{2,3} |- |\d+\. |\||>)/;

const cells = (line: string) =>
  line
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((cell) => parseInline(cell.trim()));

export function parseMarkdown(source: string): Block[] {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
  let i = 0;
  const takeWhile = (test: (line: string) => boolean) => {
    const taken: string[] = [];
    while (i < lines.length && test(lines[i] ?? "")) taken.push(lines[i++] ?? "");
    return taken;
  };

  while (i < lines.length) {
    const line = lines[i] ?? "";
    if (!line.trim()) {
      i += 1;
      continue;
    }
    const heading = /^(#{2,3}) (.*?)(?: \{#([a-z0-9-]+)\})?$/.exec(line);
    if (heading) {
      const [, marks = "", title = "", id] = heading;
      blocks.push({
        type: "heading",
        level: marks.length === 2 ? 2 : 3,
        id: id ?? headingId(title),
        text: parseInline(title),
      });
      i += 1;
    } else if (BULLET.test(line) || NUMBERED.test(line)) {
      const ordered = NUMBERED.test(line);
      const pattern = ordered ? NUMBERED : BULLET;
      const items = takeWhile((next) => pattern.test(next));
      blocks.push({
        type: "list",
        ordered,
        items: items.map((item) => parseInline(item.replace(pattern, ""))),
      });
    } else if (line.startsWith("|")) {
      const [head = "", , ...rows] = takeWhile((next) => next.startsWith("|"));
      blocks.push({ type: "table", head: cells(head), rows: rows.map(cells) });
    } else if (line.startsWith(">")) {
      const quoted = takeWhile((next) => next.startsWith(">"));
      blocks.push({
        type: "quote",
        blocks: parseMarkdown(quoted.map((next) => next.replace(/^> ?/, "")).join("\n")),
      });
    } else {
      const text = takeWhile((next) => next.trim() !== "" && !SPECIAL.test(next));
      blocks.push({ type: "paragraph", text: parseInline(text.join(" ")) });
    }
  }
  return blocks;
}

/** Completa las marcas `{{clave}}`. Una marca sin valor es un error: no se publica a medias. */
export function fillPlaceholders(source: string, values: Record<string, string>): string {
  return source.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    const value = values[key];
    if (value === undefined) throw new Error(`Falta el valor de {{${key}}}`);
    return value;
  });
}
