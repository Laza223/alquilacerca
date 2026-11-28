import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { consumeRateLimit } from "@/lib/rate-limit";
import { testDb, truncate } from "./helpers";

const db = testDb();

beforeEach(async () => {
  await truncate(db, ["rate_limits"]);
});

afterAll(async () => {
  await db.$client.end();
});

describe("consumeRateLimit", () => {
  const rule = { limit: 3, windowSeconds: 600 };
  const now = new Date("2026-11-28T15:02:00Z");

  it("deja pasar hasta el límite y después pide esperar", async () => {
    const results = [];
    for (let i = 0; i < 5; i++) results.push(await consumeRateLimit(db, "test:a", rule, now));
    expect(results.map((r) => r.ok)).toEqual([true, true, true, false, false]);
    const blocked = results[3];
    if (blocked?.ok !== false) throw new Error("esperaba un rechazo");
    // La ventana de 10 minutos arrancó a las 15:00; faltan 8 minutos.
    expect(blocked.retryAfterSeconds).toBe(480);
  });

  it("cuenta bien con pedidos simultáneos", async () => {
    const results = await Promise.all(
      Array.from({ length: 20 }, () => consumeRateLimit(db, "test:b", rule, now)),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(3);
    expect(results.map((r) => r.count).sort((a, b) => a - b)).toEqual(
      Array.from({ length: 20 }, (_, i) => i + 1),
    );
  });

  it("vuelve a dejar pasar en la ventana siguiente, sin ninguna tarea programada", async () => {
    for (let i = 0; i < 4; i++) await consumeRateLimit(db, "test:c", rule, now);
    const later = new Date("2026-11-28T15:10:00Z");
    expect((await consumeRateLimit(db, "test:c", rule, later)).ok).toBe(true);
  });

  it("separa claves distintas", async () => {
    for (let i = 0; i < 4; i++) await consumeRateLimit(db, "test:d", rule, now);
    expect((await consumeRateLimit(db, "test:e", rule, now)).ok).toBe(true);
  });
});
