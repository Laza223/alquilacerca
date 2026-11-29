import { describe, expect, it } from "vitest";
import { findBrokerKeywords, findContactData } from "@/modules/listings/text-checks";

const KEYWORDS = ["palabraprueba", "frase de prueba"];
const noAddress = { streetText: null, allowAddress: false };

describe("palabras de inmobiliaria", () => {
  it("encuentra la palabra sin importar mayúsculas, tildes ni plural", () => {
    expect(findBrokerKeywords("Atiende PALABRAPRUEBA", KEYWORDS)).toEqual(["palabraprueba"]);
    expect(findBrokerKeywords("varias palabrapruebas", KEYWORDS)).toEqual(["palabraprueba"]);
    expect(findBrokerKeywords("Frase  de   prueba incluida", KEYWORDS)).toEqual([
      "frase de prueba",
    ]);
    expect(findBrokerKeywords("Con tíldé", ["tilde"])).toEqual(["tilde"]);
  });

  it("no encuentra la palabra dentro de otra", () => {
    expect(findBrokerKeywords("superpalabraprueba", KEYWORDS)).toEqual([]);
    expect(findBrokerKeywords("Depto luminoso", KEYWORDS)).toEqual([]);
  });
});

describe("datos de contacto en el texto", () => {
  it.each([
    ["Llamame al 2323 15 123456", "phone"],
    ["whatsapp 11-2345-6789", "phone"],
    ["Tel: (02323) 42-1234", "phone"],
    ["+54 9 2323 123456", "phone"],
    ["Escribime a dueno@example.com", "email"],
    ["dueno arroba gmail punto com", "email"],
    ["Mirá más fotos en www.ejemplo.com", "link"],
    ["https://ejemplo.com.ar/aviso", "link"],
    ["Seguinos en misitio.com.ar", "link"],
    ["Más info en @mi.cuenta", "link"],
  ])("detecta %s", (text, kind) => {
    expect(findContactData(text, noAddress)).toContain(kind);
  });

  it.each([
    "Precio $450.000 por mes",
    "Alquiler 1.200.000 pesos",
    "Expensas $ 85.000",
    "US$ 650 por mes",
    "Contrato 2025-2027, ajuste cada 4 meses",
    "2 ambientes, 1 baño, 45 m2, a 300 metros de la estación",
    "Departamento luminoso, a dos cuadras de la avenida",
    "Cerca de la ruta 5 y del centro",
    "Actualizado al 2025",
  ])("no marca: %s", (text) => {
    expect(findContactData(text, noAddress)).toEqual([]);
  });

  it.each([
    "Sobre Av. Mitre 1234",
    "calle 9 de Julio 456, planta baja",
    "Mitre al 1200",
    "Pasaje Los Aromos 80",
  ])("detecta la dirección en %s", (text) => {
    expect(findContactData(text, noAddress)).toEqual(["address"]);
  });

  it("detecta la calle que el dueño cargó", () => {
    expect(
      findContactData("La casa está en San Martín 845, al lado del kiosco", {
        streetText: "San Martín 845",
        allowAddress: false,
      }),
    ).toEqual(["address"]);
  });

  it("la dirección está permitida si el dueño la muestra", () => {
    expect(
      findContactData("Sobre Av. Mitre 1234", { streetText: "Av. Mitre 1234", allowAddress: true }),
    ).toEqual([]);
  });
});
