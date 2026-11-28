import { describe, expect, it } from "vitest";
import {
  dayKey,
  endOfDayBuenosAires,
  formatDate,
  formatDateLong,
  formatTime,
  formatWait,
  startOfDayBuenosAires,
} from "@/lib/dates";

describe("fechas en hora de Buenos Aires", () => {
  // 28/11/2026 01:30 UTC es todavía 27/11 a las 22:30 en Buenos Aires.
  const lateNightUtc = new Date("2026-11-28T01:30:00Z");
  const noonBa = new Date("2026-11-28T15:00:00Z");

  it("formatea la fecha corta", () => {
    expect(formatDate(noonBa)).toBe("28/11/2026");
    expect(formatDate(lateNightUtc)).toBe("27/11/2026");
  });

  it("formatea la fecha en texto", () => {
    expect(formatDateLong(noonBa)).toBe("28 de noviembre");
    expect(formatDateLong(noonBa, { withYear: true })).toBe("28 de noviembre de 2026");
    expect(formatDateLong(new Date("2026-03-01T12:00:00Z"))).toBe("1 de marzo");
  });

  it("formatea la hora", () => {
    expect(formatTime(noonBa)).toBe("12:00");
  });

  it("calcula la clave del día", () => {
    expect(dayKey(noonBa)).toBe("2026-11-28");
    expect(dayKey(lateNightUtc)).toBe("2026-11-27");
  });

  it("calcula el inicio y el fin del día", () => {
    expect(startOfDayBuenosAires(noonBa).toISOString()).toBe("2026-11-28T03:00:00.000Z");
    expect(endOfDayBuenosAires(noonBa).toISOString()).toBe("2026-11-29T03:00:00.000Z");
    expect(startOfDayBuenosAires(lateNightUtc).toISOString()).toBe("2026-11-27T03:00:00.000Z");
  });

  it("el inicio del día es estable", () => {
    const start = startOfDayBuenosAires(noonBa);
    expect(startOfDayBuenosAires(start).toISOString()).toBe(start.toISOString());
  });
});

describe("formatWait", () => {
  it.each([
    [1, "1 minuto"],
    [60, "1 minuto"],
    [61, "2 minutos"],
    [59 * 60, "59 minutos"],
    [60 * 60, "1 hora"],
    [90 * 60, "2 horas"],
  ])("%s segundos → %s", (seconds, expected) => {
    expect(formatWait(seconds)).toBe(expected);
  });
});
