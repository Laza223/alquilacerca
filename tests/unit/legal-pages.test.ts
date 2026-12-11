import { describe, expect, it } from "vitest";
import { HELP_MARKDOWN } from "@/content/legal/help";
import { PRIVACY_MARKDOWN } from "@/content/legal/privacy";
import { TERMS_MARKDOWN } from "@/content/legal/terms";
import { parseConsent } from "@/lib/consent";
import { CONTACT_EMAIL } from "@/lib/contact";
import { fillPlaceholders, parseMarkdown } from "@/lib/simple-markdown";

const values = { email: CONTACT_EMAIL, draftDays: "99" };

describe("textos legales", () => {
  it.each([
    ["términos", TERMS_MARKDOWN],
    ["privacidad", PRIVACY_MARKDOWN],
    ["ayuda", HELP_MARKDOWN],
  ])("%s no deja marcas sin completar ni decisiones pendientes", (_, source) => {
    const text = fillPlaceholders(source, values);
    expect(text).not.toMatch(/\{\{|\}\}|PENDIENTE|Borrador|\[[A-ZÁÉÍÓÚÑ ]{4,}\]/);
    expect(parseMarkdown(text).length).toBeGreaterThan(5);
  });

  it("una marca sin valor es un error, no un hueco en la página", () => {
    expect(() => fillPlaceholders("Hola {{nombre}}", {})).toThrow("nombre");
  });

  it("no publica datos fiscales ni promete comprobantes, y sí el email de atención", () => {
    const terms = fillPlaceholders(TERMS_MARKDOWN, values);
    const privacy = fillPlaceholders(PRIVACY_MARKDOWN, values);
    for (const text of [terms, privacy, fillPlaceholders(HELP_MARKDOWN, values)]) {
      expect(text).toContain(CONTACT_EMAIL);
      expect(text).not.toMatch(/CUIT|Condición fiscal|Domicilio:|dato en trámite/);
    }
    expect(terms).not.toMatch(/emite el comprobante|Te mandamos el comprobante/);
  });

  it("el enlace de cookies cae en su sección", () => {
    const headings = parseMarkdown(fillPlaceholders(PRIVACY_MARKDOWN, values)).flatMap((block) =>
      block.type === "heading" ? [block.id] : [],
    );
    expect(headings).toContain("cookies");
  });
});

describe("markdown de los textos", () => {
  it("entiende títulos, listas, tablas, citas, negrita y enlaces", () => {
    const blocks = parseMarkdown(
      "## Título {#ancla}\n\nUn **dato** con [enlace](/baja).\n\n- uno\n- dos\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n> cita",
    );
    expect(blocks.map((block) => block.type)).toEqual([
      "heading",
      "paragraph",
      "list",
      "table",
      "quote",
    ]);
    expect(blocks[0]).toMatchObject({ id: "ancla", level: 2 });
    expect(blocks[1]).toMatchObject({
      text: [
        { type: "text", value: "Un " },
        { type: "strong" },
        { type: "text", value: " con " },
        { type: "link", href: "/baja" },
        { type: "text", value: "." },
      ],
    });
    expect(blocks[3]).toMatchObject({ rows: [[[{ value: "1" }], [{ value: "2" }]]] });
  });
});

describe("elección de cookies", () => {
  it("solo vale una elección explícita", () => {
    expect(parseConsent("a=1; ac_consent=accepted")).toBe("accepted");
    expect(parseConsent("ac_consent=rejected")).toBe("rejected");
    expect(parseConsent("ac_consent=otra")).toBeNull();
    expect(parseConsent("")).toBeNull();
  });
});
