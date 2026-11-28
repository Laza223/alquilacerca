import { describe, expect, it } from "vitest";
import { clientIpFrom } from "@/modules/auth/otp-guard";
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
