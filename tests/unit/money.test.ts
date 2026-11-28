import { describe, expect, it } from "vitest";
import { formatMoney, parseMoneyInput } from "@/lib/money";

describe("formatMoney", () => {
  it.each([
    [450000, "ARS", "$450.000"],
    [650, "USD", "US$ 650"],
    [0, "ARS", "$0"],
    [999, "ARS", "$999"],
    [1000, "ARS", "$1.000"],
    [1234567890, "ARS", "$1.234.567.890"],
    [12000n, "USD", "US$ 12.000"],
    [-1500, "ARS", "-$1.500"],
  ] as const)("%s %s → %s", (amount, currency, expected) => {
    expect(formatMoney(amount, currency)).toBe(expected);
  });

  it("usa pesos por defecto", () => {
    expect(formatMoney(25000)).toBe("$25.000");
  });

  it("rechaza montos con decimales", () => {
    expect(() => formatMoney(10.5)).toThrow();
    expect(() => formatMoney(Number.NaN)).toThrow();
  });
});

describe("parseMoneyInput", () => {
  it.each([
    ["450.000", 450000],
    ["$ 450000", 450000],
    ["US$ 650", 650],
    ["", null],
    ["abc", null],
  ])("%j → %j", (input, expected) => {
    expect(parseMoneyInput(input)).toBe(expected);
  });
});
