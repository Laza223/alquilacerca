import { describe, expect, it } from "vitest";
import { findGuide, guidePath, GUIDES } from "@/content/guides";
import { PROPERTY_TYPE_SLUGS } from "@/lib/slugs";
import { articleJsonLd } from "@/lib/seo";
import { parseMarkdown, type Block, type Inline } from "@/lib/simple-markdown";

/** Rutas internas a las que una guía puede enlazar. */
const INTERNAL_LINKS = /^\/($|publicar$|ayuda$|guias(\/[a-z0-9-]+)?$|buenos-aires\/[a-z0-9-]+$)/;

function links(nodes: Inline[]): string[] {
  return nodes.flatMap((node) =>
    node.type === "link"
      ? [node.href, ...links(node.children)]
      : node.type === "strong"
        ? links(node.children)
        : [],
  );
}

function blockLinks(block: Block): string[] {
  switch (block.type) {
    case "heading":
    case "paragraph":
      return links(block.text);
    case "list":
      return block.items.flatMap(links);
    case "table":
      return [...block.head, ...block.rows.flat()].flatMap(links);
    case "quote":
      return block.blocks.flatMap(blockLinks);
  }
}

describe("guías", () => {
  it("cada dirección es única, estable y no choca con un tipo de propiedad", () => {
    const slugs = GUIDES.map((guide) => guide.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) {
      expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(Object.values(PROPERTY_TYPE_SLUGS)).not.toContain(slug);
      expect(findGuide(slug)?.slug).toBe(slug);
      expect(guidePath(slug)).toBe(`/guias/${slug}`);
    }
    expect(findGuide("no-existe")).toBeNull();
  });

  it.each(GUIDES.map((guide) => [guide.slug, guide] as const))(
    "%s tiene título, descripción, fechas y contenido completo",
    (_, guide) => {
      expect(guide.title.length).toBeGreaterThan(20);
      expect(guide.title.length).toBeLessThanOrEqual(60);
      expect(guide.description.length).toBeGreaterThanOrEqual(110);
      expect(guide.description.length).toBeLessThanOrEqual(165);
      expect(guide.publishedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(guide.updatedAt >= guide.publishedAt).toBe(true);
      expect(guide.markdown).not.toMatch(/\{\{|\}\}|PENDIENTE|Borrador|\[[A-ZÁÉÍÓÚÑ ]{4,}\]/);
      const blocks = parseMarkdown(guide.markdown);
      expect(blocks.filter((block) => block.type === "heading").length).toBeGreaterThanOrEqual(4);
      expect(guide.markdown.split(/\s+/).length).toBeGreaterThan(400);
    },
  );

  it.each(GUIDES.map((guide) => [guide.slug, guide] as const))(
    "%s solo enlaza a páginas del sitio que se indexan",
    (_, guide) => {
      const hrefs = parseMarkdown(guide.markdown).flatMap(blockLinks);
      for (const href of hrefs) expect(href, href).toMatch(INTERNAL_LINKS);
    },
  );

  it.each(GUIDES.map((guide) => [guide.slug, guide] as const))(
    "%s no promete precios ni habla de comisiones",
    (_, guide) => {
      expect(guide.markdown).not.toMatch(/\$\s?\d|gratis|comisi[oó]n/i);
    },
  );

  it("los datos estructurados llevan fechas, dirección absoluta y al sitio como autor", () => {
    const guide = GUIDES[0];
    if (!guide) throw new Error("No hay guías");
    const data = articleJsonLd(guide);
    expect(data).toMatchObject({
      "@type": "Article",
      headline: guide.title,
      datePublished: guide.publishedAt,
      dateModified: guide.updatedAt,
      author: { "@type": "Organization", name: "AlquilaCerca" },
    });
    expect(String(data.url)).toMatch(/^https?:\/\/.+\/guias\//);
  });
});
