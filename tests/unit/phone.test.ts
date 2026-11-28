import { describe, expect, it } from "vitest";
import { normalizeArPhone, PHONE_ERROR_MESSAGE, whatsappUrl } from "@/lib/phone";

describe("normalizeArPhone", () => {
  // Los seis ejemplos de docs/designs/moderacion-y-privacidad.md (criterio 6 de M0).
  it.each([
    ["2323 123456", "+5492323123456"],
    ["02323 15 123456", "+5492323123456"],
    ["+54 9 2323 12-3456", "+5492323123456"],
    ["54 2323 123456", "+5492323123456"],
    ["11 2345 6789", "+5491123456789"],
    ["011 15 2345 6789", "+5491123456789"],
  ])("normaliza %s como %s", (input, expected) => {
    expect(normalizeArPhone(input)).toEqual({ ok: true, e164: expected });
  });

  it.each([
    ["+5492323123456", "+5492323123456"],
    ["0054 9 11 2345 6789", "+5491123456789"],
    ["(0221) 15-456-7890", "+5492214567890"],
    ["221 456 7890", "+5492214567890"],
  ])("también acepta %s", (input, expected) => {
    expect(normalizeArPhone(input)).toEqual({ ok: true, e164: expected });
  });

  it.each([
    [""],
    ["hola"],
    ["123456"],
    ["15 2345 6789"],
    ["2323 12345"],
    ["2323 1234567"],
    ["+1 415 555 2671"],
    ["0800 333 4444"],
    ["54 9 2323 123456 789"],
  ])("rechaza %j con un mensaje que muestra un ejemplo", (input) => {
    expect(normalizeArPhone(input)).toEqual({ ok: false, error: PHONE_ERROR_MESSAGE });
    expect(PHONE_ERROR_MESSAGE).toContain("2323 123456");
  });
});

describe("whatsappUrl", () => {
  it("arma el enlace sin el +", () => {
    expect(whatsappUrl("+5492323123456")).toBe("https://wa.me/5492323123456");
  });

  it("codifica el mensaje", () => {
    expect(whatsappUrl("+5492323123456", "Hola, vi tu aviso")).toBe(
      "https://wa.me/5492323123456?text=Hola%2C%20vi%20tu%20aviso",
    );
  });
});
