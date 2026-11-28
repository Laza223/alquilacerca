import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isSettingKey, parseSettingValue, settingKeys } from "@/modules/settings/definitions";

describe("definiciones de app_settings", () => {
  it("valida el tipo de cada valor", () => {
    expect(parseSettingValue("otp_limit_email", { max: 5, windowMinutes: 60 })).toEqual({
      max: 5,
      windowMinutes: 60,
    });
    expect(() => parseSettingValue("otp_limit_email", 5)).toThrow();
    expect(() => parseSettingValue("contact_limit_hour", 0)).toThrow();
    expect(() => parseSettingValue("price_outlier_ratio", 2)).toThrow();
    expect(parseSettingValue("broker_keywords", ["inmobiliaria"])).toEqual(["inmobiliaria"]);
  });

  it("reconoce solo las claves definidas", () => {
    expect(isSettingKey("otp_limit_device")).toBe(true);
    expect(isSettingKey("cualquier_cosa")).toBe(false);
  });

  it("el archivo de ejemplo del repo lista todas las claves y ningún valor", () => {
    const example = JSON.parse(readFileSync("settings.seed.example.json", "utf8")) as Record<
      string,
      unknown
    >;
    const keys = Object.keys(example).filter((key) => !key.startsWith("_"));
    expect(keys.sort()).toEqual([...settingKeys].sort());
    for (const key of keys) expect(example[key]).toBeNull();
  });
});
