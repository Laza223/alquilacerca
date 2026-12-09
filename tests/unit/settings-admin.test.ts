/**
 * Configuración desde admin (M6, tarea 14): el control de cada clave se deduce del esquema, los
 * valores se leen en su unidad, los cambios grandes se detectan y las claves se contrastan entre
 * sí. Los números de acá son de prueba: no son los valores del sitio.
 */
import { describe, expect, it } from "vitest";
import {
  changeSeverity,
  checkCoherence,
  controlForKey,
  formatSettingValue,
  SETTING_GROUPS,
  settingMeta,
  validateSettingValue,
} from "@/modules/settings/admin-meta";
import { settingDefinitions, settingKeys } from "@/modules/settings/definitions";
import { draftFromValue, inferControl, valueFromDraft } from "@/modules/settings/schema-introspect";
import { z } from "zod";

describe("control de cada clave", () => {
  it.each(settingKeys)("%s tiene un control reconocido, un tema y una explicación", (key) => {
    expect(controlForKey(key).kind).not.toBe("fallback");
    const meta = settingMeta(key);
    expect(meta.group).not.toBe("other");
    expect(SETTING_GROUPS.some((group) => group.id === meta.group)).toBe(true);
    expect(meta.label).not.toBe(key);
    expect(settingDefinitions[key].description.length).toBeGreaterThan(15);
  });

  it("deduce el tipo de control del esquema", () => {
    expect(controlForKey("max_photo_bytes").kind).toBe("bytes");
    expect(controlForKey("price_outlier_ratio").kind).toBe("percent");
    expect(controlForKey("report_new_account_weight").kind).toBe("percent");
    expect(controlForKey("report_scam_weight").kind).toBe("decimal");
    expect(controlForKey("otp_limit_email").kind).toBe("rate_window");
    expect(controlForKey("draft_reminder_hours").kind).toBe("number_list");
    expect(controlForKey("broker_keywords").kind).toBe("text_list");
    expect(controlForKey("contact_limit_hour")).toMatchObject({
      kind: "integer",
      bounds: { min: 0, minExclusive: true, max: null },
    });
    expect(controlForKey("report_new_account_days")).toMatchObject({
      kind: "integer",
      bounds: { min: 0, minExclusive: false },
    });
  });

  it("reconoce booleano y texto, y lo desconocido cae en el último recurso", () => {
    expect(inferControl(z.boolean()).kind).toBe("boolean");
    expect(inferControl(z.string().min(2).max(9))).toEqual({
      kind: "text",
      minLength: 2,
      maxLength: 9,
    });
    expect(inferControl(z.record(z.string(), z.number())).kind).toBe("fallback");
    expect(inferControl(z.array(z.object({ a: z.string() }))).kind).toBe("fallback");
  });
});

describe("lo que se escribe y lo que se guarda", () => {
  const bytes = controlForKey("max_photo_bytes");
  const percent = controlForKey("price_outlier_ratio");
  const window = controlForKey("otp_limit_email");
  const list = controlForKey("draft_reminder_hours");
  const words = controlForKey("broker_keywords");

  it("MB ↔ bytes", () => {
    expect(draftFromValue(bytes, 2_500_000).main).toBe("2,5");
    expect(valueFromDraft(bytes, { main: "2,5", second: "" })).toEqual({
      ok: true,
      value: 2_500_000,
    });
    expect(valueFromDraft(bytes, { main: "3", second: "" })).toEqual({
      ok: true,
      value: 3_000_000,
    });
  });

  it("porcentaje ↔ proporción", () => {
    expect(draftFromValue(percent, 0.35).main).toBe("35");
    expect(valueFromDraft(percent, { main: "35", second: "" })).toEqual({ ok: true, value: 0.35 });
  });

  it("ventana y listas", () => {
    expect(valueFromDraft(window, { main: "5", second: "15" })).toEqual({
      ok: true,
      value: { max: 5, windowMinutes: 15 },
    });
    expect(draftFromValue(window, { max: 5, windowMinutes: 15 })).toEqual({
      main: "5",
      second: "15",
    });
    expect(valueFromDraft(list, { main: "24, 48 72", second: "" })).toEqual({
      ok: true,
      value: [24, 48, 72],
    });
    expect(valueFromDraft(list, { main: "24, x", second: "" }).ok).toBe(false);
    expect(valueFromDraft(words, { main: "uno\n dos ,uno,,", second: "" })).toEqual({
      ok: true,
      value: ["uno", "dos"],
    });
  });

  it("lo que no es un número se rechaza en criollo", () => {
    const result = valueFromDraft(bytes, { main: "mucho", second: "" });
    expect(result).toEqual({ ok: false, message: expect.stringContaining("Escribí un número") });
  });

  it("los límites del esquema se validan con un mensaje claro", () => {
    expect(validateSettingValue("contact_limit_hour", 4)).toEqual({ ok: true, value: 4 });
    const zero = validateSettingValue("contact_limit_hour", 0);
    expect(zero).toEqual({ ok: false, message: "Ingresá un número entero mayor que 0." });
    expect(validateSettingValue("contact_limit_hour", 1.5).ok).toBe(false);
    expect(validateSettingValue("price_outlier_ratio", 1.2)).toMatchObject({
      ok: false,
      message: expect.stringContaining("porcentaje"),
    });
    expect(validateSettingValue("max_photo_bytes", -1).ok).toBe(false);
    expect(validateSettingValue("otp_limit_email", 5).ok).toBe(false);
  });

  it("solo se valida la forma: listas no vacías, sin máximos de negocio", () => {
    expect(validateSettingValue("broker_keywords", []).ok).toBe(false);
    expect(validateSettingValue("broker_keywords", ["  "]).ok).toBe(false);
    expect(validateSettingValue("draft_reminder_hours", []).ok).toBe(false);
    // Un número muy grande es válido: si es razonable lo decide Lazar, no el código (regla 6).
    expect(validateSettingValue("contact_limit_hour", 1_000_000).ok).toBe(true);
  });
});

describe("valor legible", () => {
  it("usa la unidad de cada clave", () => {
    expect(formatSettingValue(settingMeta("max_photo_bytes").unit, 5_000_000)).toBe("5 MB");
    expect(formatSettingValue(settingMeta("contact_limit_hour").unit, 3)).toBe("3 por hora");
    expect(formatSettingValue(settingMeta("contact_limit_day").unit, 3)).toBe("3 por día");
    expect(formatSettingValue(settingMeta("price_outlier_ratio").unit, 0.5)).toBe("50 %");
    expect(formatSettingValue(settingMeta("draft_retention_days").unit, 1)).toBe("1 día");
    expect(formatSettingValue(settingMeta("draft_retention_days").unit, 7)).toBe("7 días");
    expect(formatSettingValue(settingMeta("draft_reminder_hours").unit, [24, 48])).toBe(
      "24, 48 horas",
    );
    expect(formatSettingValue(settingMeta("max_photos_per_listing").unit, 1)).toBe("1 foto");
    expect(formatSettingValue(settingMeta("report_scam_weight").unit, 3)).toBe("3 veces");
    expect(formatSettingValue(settingMeta("broker_keywords").unit, ["a", "b"])).toBe("a, b");
    expect(formatSettingValue(settingMeta("broker_keywords").unit, [])).toBe("Sin palabras");
  });

  it("las ventanas se leen en la unidad natural", () => {
    const unit = settingMeta("otp_limit_email").unit;
    expect(formatSettingValue(unit, { max: 5, windowMinutes: 15 })).toBe(
      "5 pedidos cada 15 minutos",
    );
    expect(formatSettingValue(unit, { max: 1, windowMinutes: 60 })).toBe("1 pedido cada hora");
    expect(formatSettingValue(unit, { max: 2, windowMinutes: 120 })).toBe("2 pedidos cada 2 horas");
    expect(formatSettingValue(unit, { max: 2, windowMinutes: 1440 })).toBe("2 pedidos cada día");
  });
});

describe("cambios grandes", () => {
  it("10 veces o más, en cualquier dirección", () => {
    expect(changeSeverity(3, 30)).toBe("tenfold");
    expect(changeSeverity(30, 3)).toBe("tenfold");
    expect(changeSeverity(3, 29)).toBeNull();
    expect(changeSeverity(3, 4)).toBeNull();
  });

  it("a cero, o una lista vaciada", () => {
    expect(changeSeverity(3, 0)).toBe("zero");
    expect(changeSeverity(["a"], [])).toBe("zero");
    expect(changeSeverity({ max: 5, windowMinutes: 15 }, { max: 0, windowMinutes: 15 })).toBe(
      "zero",
    );
  });

  it("en una ventana, mira cada número", () => {
    expect(changeSeverity({ max: 5, windowMinutes: 15 }, { max: 5, windowMinutes: 150 })).toBe(
      "tenfold",
    );
    expect(changeSeverity({ max: 5, windowMinutes: 15 }, { max: 6, windowMinutes: 20 })).toBeNull();
  });

  it("sin valor anterior no hay comparación", () => {
    expect(changeSeverity(null, 5)).toBeNull();
  });
});

describe("coherencia entre claves", () => {
  it("por hora no puede superar por día", () => {
    expect(
      checkCoherence("contact_limit_hour", { contact_limit_hour: 5, contact_limit_day: 4 }),
    ).toHaveLength(1);
    expect(
      checkCoherence("contact_limit_day", { contact_limit_hour: 5, contact_limit_day: 4 }),
    ).toHaveLength(1);
    expect(
      checkCoherence("contact_limit_hour", { contact_limit_hour: 4, contact_limit_day: 4 }),
    ).toEqual([]);
  });

  it("la foto comprimida no puede pesar más que la original", () => {
    expect(
      checkCoherence("max_photo_bytes", {
        max_photo_bytes: 3_000_000,
        max_original_photo_bytes: 2_000_000,
      }),
    ).toHaveLength(1);
    expect(
      checkCoherence("max_original_photo_bytes", {
        max_photo_bytes: 1_000_000,
        max_original_photo_bytes: 2_000_000,
      }),
    ).toEqual([]);
  });

  it("los recordatorios llegan antes de que se borre el borrador", () => {
    expect(
      checkCoherence("draft_reminder_hours", {
        draft_reminder_hours: [24, 72],
        draft_retention_days: 3,
      }),
    ).toHaveLength(1);
    expect(
      checkCoherence("draft_retention_days", {
        draft_reminder_hours: [24, 48],
        draft_retention_days: 3,
      }),
    ).toEqual([]);
    expect(
      checkCoherence("draft_retention_days", {
        draft_reminder_hours: [24, 48],
        draft_retention_days: 2,
      }),
    ).toHaveLength(1);
  });

  it("los recordatorios van de menor a mayor", () => {
    expect(checkCoherence("draft_reminder_hours", { draft_reminder_hours: [48, 24] })).toHaveLength(
      1,
    );
    expect(checkCoherence("draft_reminder_hours", { draft_reminder_hours: [24, 24] })).toHaveLength(
      1,
    );
    expect(checkCoherence("draft_reminder_hours", { draft_reminder_hours: [24, 48] })).toEqual([]);
  });

  it("el aviso de contactos raros tiene que poder saltar", () => {
    expect(
      checkCoherence("contact_anomaly_threshold", {
        contact_anomaly_threshold: 9,
        contact_limit_day: 4,
      }),
    ).toHaveLength(1);
  });

  it("sin la otra clave cargada, o sin relación con la que cambia, no se chequea", () => {
    expect(checkCoherence("contact_limit_hour", { contact_limit_hour: 5 })).toEqual([]);
    expect(
      checkCoherence("max_photos_per_listing", { contact_limit_hour: 5, contact_limit_day: 4 }),
    ).toEqual([]);
  });
});
