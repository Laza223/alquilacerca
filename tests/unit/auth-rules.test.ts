import { describe, expect, it } from "vitest";
import { googleErrorMessage } from "@/modules/auth/auth-client";
import { clientIpFrom, ipForLimit } from "@/modules/auth/otp-guard";
import { safeReturnPath } from "@/modules/auth/return-path";
import { parseAdminEmails, roleForEmail } from "@/modules/auth/roles";

describe("roles", () => {
  const admins = parseAdminEmails(" Lazar@Example.com ,otra@example.com,, no-es-un-email ");

  it("lee la lista sin importar espacios ni mayúsculas", () => {
    expect([...admins].sort()).toEqual(["lazar@example.com", "otra@example.com"]);
  });

  it("da admin solo a los emails de la lista", () => {
    expect(roleForEmail("LAZAR@example.com", admins)).toBe("admin");
    expect(roleForEmail("alguien@example.com", admins)).toBe("user");
    expect(roleForEmail("alguien@example.com", parseAdminEmails(undefined))).toBe("user");
  });
});

describe("safeReturnPath", () => {
  it.each([
    ["/propiedad/depto-1001", "/propiedad/depto-1001"],
    ["/buscar?tipo=casas#mapa", "/buscar?tipo=casas#mapa"],
    ["https://otra-web.com", "/"],
    ["//otra-web.com/x", "/"],
    ["/\\otra-web.com", "/"],
    ["javascript:alert(1)", "/"],
    ["/ingresar", "/"],
    ["", "/"],
    [null, "/"],
  ])("%j → %j", (input, expected) => {
    expect(safeReturnPath(input)).toBe(expected);
  });
});

describe("clientIpFrom", () => {
  it("toma la primera IP de la cadena", () => {
    expect(clientIpFrom(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }))).toBe(
      "203.0.113.7",
    );
    expect(clientIpFrom(new Headers({ "x-real-ip": "198.51.100.2" }))).toBe("198.51.100.2");
    expect(clientIpFrom(new Headers())).toBeNull();
  });
});

describe("ipForLimit", () => {
  it("deja igual una IPv4 y agrupa las IPv6 por /64", () => {
    expect(ipForLimit("203.0.113.7")).toBe("203.0.113.7");
    const a = ipForLimit("2001:db8:abcd:12:1111:2222:3333:4444");
    const b = ipForLimit("2001:DB8:abcd:12::9");
    const otherNetwork = ipForLimit("2001:db8:abcd:13::9");
    expect(a).toBe(b);
    expect(otherNetwork).not.toBe(a);
  });

  it("trata una IPv4 mapeada en IPv6 como la IPv4", () => {
    expect(ipForLimit("::ffff:203.0.113.7")).toBe("203.0.113.7");
  });

  it("sin IP no hay nada que normalizar", () => {
    expect(ipForLimit(null)).toBeNull();
    expect(ipForLimit("")).toBeNull();
  });
});

describe("googleErrorMessage", () => {
  it("si el servidor frenó por intentos, muestra su mensaje con la espera", () => {
    expect(
      googleErrorMessage({ code: "RATE_LIMITED", message: "Probá de nuevo en 1 minuto." }),
    ).toBe("Probá de nuevo en 1 minuto.");
  });

  it("ante cualquier otro error, manda al código por email", () => {
    const fallback = "No pudimos abrir Google. Probá con un código por email.";
    expect(googleErrorMessage({ code: "OTRO", message: "x" })).toBe(fallback);
    expect(googleErrorMessage({ code: "RATE_LIMITED" })).toBe(fallback);
    expect(googleErrorMessage({})).toBe(fallback);
  });
});
