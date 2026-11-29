import { describe, expect, it } from "vitest";
import { decryptText, deriveSecretKeys, encryptText, fingerprint } from "@/lib/crypto";

const keys = deriveSecretKeys("una-clave-de-prueba-de-al-menos-32-caracteres");
const otherKeys = deriveSecretKeys("otra-clave-de-prueba-de-al-menos-32-caracteres");

describe("cifrado del DNI", () => {
  it("cifra y descifra con la misma clave", () => {
    const encrypted = encryptText("30123456", keys);
    expect(encrypted.startsWith("v1.")).toBe(true);
    expect(encrypted).not.toContain("30123456");
    expect(decryptText(encrypted, keys)).toBe("30123456");
  });

  it("dos cifrados del mismo dato son distintos", () => {
    expect(encryptText("30123456", keys)).not.toBe(encryptText("30123456", keys));
  });

  it("otra clave no lo puede leer", () => {
    const encrypted = encryptText("30123456", keys);
    expect(() => decryptText(encrypted, otherKeys)).toThrow();
  });

  it("un dato alterado no se acepta", () => {
    const [version, iv, tag, data] = encryptText("30123456", keys).split(".");
    const flipped = Buffer.from(data!, "base64url");
    flipped[0] = (flipped[0] ?? 0) ^ 1;
    expect(() =>
      decryptText([version, iv, tag, flipped.toString("base64url")].join("."), keys),
    ).toThrow();
  });

  it("la huella es estable, depende de la clave y no contiene el dato", () => {
    expect(fingerprint("30123456", keys)).toBe(fingerprint("30123456", keys));
    expect(fingerprint("30123456", keys)).not.toBe(fingerprint("30123457", keys));
    expect(fingerprint("30123456", keys)).not.toBe(fingerprint("30123456", otherKeys));
    expect(fingerprint("30123456", keys)).not.toContain("30123456");
  });

  it("la clave de la huella no es la del cifrado", () => {
    expect(keys.encryption.equals(keys.fingerprint)).toBe(false);
  });

  it("rechaza secretos cortos", () => {
    expect(() => deriveSecretKeys("corta")).toThrow();
  });
});
