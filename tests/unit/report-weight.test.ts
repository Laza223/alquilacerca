import { describe, expect, it } from "vitest";
import { reportWeight, type ReportWeightSettings } from "@/modules/moderation/reports";

const settings: ReportWeightSettings = {
  scamWeight: 2,
  newAccountWeight: 0.5,
  newAccountDays: 7,
  dismissedLimit: 3,
};
const now = new Date("2026-11-29T12:00:00Z");
const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000);

describe("reportWeight", () => {
  it("un reporte común de una cuenta con antigüedad pesa 1", () => {
    expect(
      reportWeight(
        { reason: "broker", reporterCreatedAt: daysAgo(30), reporterDismissed: 0 },
        settings,
        now,
      ),
    ).toBe(1);
  });

  it("'parece una estafa' pesa más", () => {
    expect(
      reportWeight(
        { reason: "scam", reporterCreatedAt: daysAgo(30), reporterDismissed: 0 },
        settings,
        now,
      ),
    ).toBe(2);
  });

  it("una cuenta nueva pesa menos, también en estafa", () => {
    expect(
      reportWeight(
        { reason: "other", reporterCreatedAt: daysAgo(1), reporterDismissed: 0 },
        settings,
        now,
      ),
    ).toBe(0.5);
    expect(
      reportWeight(
        { reason: "scam", reporterCreatedAt: daysAgo(6.9), reporterDismissed: 0 },
        settings,
        now,
      ),
    ).toBe(1);
  });

  it("al cumplir la antigüedad pesa completo", () => {
    expect(
      reportWeight(
        { reason: "wrong_info", reporterCreatedAt: daysAgo(7), reporterDismissed: 0 },
        settings,
        now,
      ),
    ).toBe(1);
  });

  it("una cuenta con varios reportes descartados deja de contar", () => {
    expect(
      reportWeight(
        { reason: "scam", reporterCreatedAt: daysAgo(30), reporterDismissed: 3 },
        settings,
        now,
      ),
    ).toBe(0);
    expect(
      reportWeight(
        { reason: "scam", reporterCreatedAt: daysAgo(30), reporterDismissed: 2 },
        settings,
        now,
      ),
    ).toBe(2);
  });
});
