import { describe, expect, it } from "vitest";
import { hidesFooter } from "@/lib/flow-paths";

describe("hidesFooter", () => {
  it("oculta el pie en cada paso del quiz de publicar", () => {
    for (const step of [
      "tipo",
      "ubicacion",
      "caracteristicas",
      "condiciones",
      "fotos",
      "titulo",
      "tus-datos",
      "vista-previa",
    ]) {
      expect(hidesFooter(`/publicar/${step}`), step).toBe(true);
    }
  });

  it("oculta el pie en el ingreso y en la edición de un aviso", () => {
    expect(hidesFooter("/ingresar")).toBe(true);
    expect(hidesFooter("/ingresar/codigo")).toBe(true);
    expect(hidesFooter("/mi-cuenta/avisos/abc-123/editar")).toBe(true);
    expect(hidesFooter("/mi-cuenta/avisos/abc-123/editar/condiciones")).toBe(true);
  });

  it("tolera la barra final", () => {
    expect(hidesFooter("/publicar/fotos/")).toBe(true);
  });

  it("deja el pie donde se cobra y en el resto del sitio", () => {
    for (const path of [
      "/",
      "/publicar",
      "/publicar/plan",
      "/publicar/continuar",
      "/publicar/en-revision",
      "/pago/resultado",
      "/mi-cuenta",
      "/mi-cuenta/avisos",
      "/mi-cuenta/avisos/abc-123",
      "/mi-cuenta/avisos/abc-123/renovar",
      "/mi-cuenta/avisos/abc-123/destacar",
      "/arrepentimiento",
      "/baja",
      "/ayuda",
      "/buscar",
    ]) {
      expect(hidesFooter(path), path).toBe(false);
    }
  });

  it("sin dirección conocida no oculta nada", () => {
    expect(hidesFooter(null)).toBe(false);
    expect(hidesFooter(undefined)).toBe(false);
  });
});
