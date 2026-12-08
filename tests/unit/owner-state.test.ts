/** Estado en palabras y acciones del panel del dueño (M5, tareas 1 a 3). */
import { describe, expect, it } from "vitest";
import { calendarDaysBetween, daysUntil } from "@/lib/dates";
import {
  dailyViewsSeries,
  ownerListingState,
  type OwnerStateInput,
} from "@/modules/listings/owner";

const now = new Date("2026-12-08T15:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const at = (days: number) => new Date(now.getTime() + days * DAY);

function state(overrides: Partial<OwnerStateInput>) {
  return ownerListingState(
    {
      status: "active",
      publishedAt: at(-10),
      expiresAt: at(20),
      featuredUntil: null,
      rentedAt: null,
      ...overrides,
    },
    now,
  );
}

describe("estado del aviso para el dueño", () => {
  it("un aviso publicado y vigente: 'Ya lo alquilé' primero, pausar, editar, renovar y destacar", () => {
    const result = state({});
    expect(result.label).toBe("Publicado");
    expect(result.daysLeft).toBe(20);
    expect(result.visible).toBe(true);
    expect(result.actions[0]).toBe("mark_rented");
    expect(result.actions).toEqual(
      expect.arrayContaining(["pause", "edit", "renew", "feature", "view", "share", "delete"]),
    );
    expect(result.actions).not.toContain("resume");
  });

  it("un aviso publicado con la vigencia vencida se ve 'Vencido' aunque la tarea no haya corrido", () => {
    const result = state({ expiresAt: at(-1) });
    expect(result.phase).toBe("expired");
    expect(result.label).toBe("Vencido");
    expect(result.daysLeft).toBe(0);
    expect(result.visible).toBe(false);
    expect(result.actions).toEqual(expect.arrayContaining(["renew", "edit", "delete"]));
    expect(result.actions).not.toContain("pause");
    expect(result.actions).not.toContain("feature");
    expect(result.actions).not.toContain("mark_rented");
  });

  it("pausado: reanudar y 'Ya lo alquilé', sin destacar ni compartir", () => {
    const result = state({ status: "paused" });
    expect(result.label).toBe("Pausado");
    expect(result.actions).toEqual(expect.arrayContaining(["resume", "mark_rented", "renew"]));
    expect(result.actions).not.toContain("feature");
    expect(result.actions).not.toContain("share");
    expect(result.visible).toBe(false);
  });

  it("alquilado: volver a publicar solo mientras dure la vigencia", () => {
    expect(state({ status: "rented", rentedAt: at(-2) }).actions).toContain("republish");
    const expired = state({ status: "rented", rentedAt: at(-2), expiresAt: at(-1) });
    expect(expired.label).toBe("Alquilado");
    expect(expired.actions).not.toContain("republish");
    expect(expired.actions).toContain("renew");
  });

  it("la ficha de un alquilado sigue en pie 30 días", () => {
    expect(state({ status: "rented", rentedAt: at(-5) }).hasPublicPage).toBe(true);
    expect(state({ status: "rented", rentedAt: at(-40) }).hasPublicPage).toBe(false);
  });

  it("antes de pagar: borrador, falta pagar y en revisión, sin editar ni renovar", () => {
    const draft = state({ status: "draft", publishedAt: null, expiresAt: null });
    expect(draft.label).toBe("Borrador");
    expect(draft.daysLeft).toBeNull();
    expect(draft.actions).toEqual(["continue_draft", "delete"]);

    const toPay = state({ status: "pending_payment", publishedAt: null, expiresAt: null });
    expect(toPay.label).toBe("Falta pagar");
    expect(toPay.actions).toEqual(["pay", "delete"]);

    const review = state({ status: "pending_review", publishedAt: null, expiresAt: null });
    expect(review.label).toBe("En revisión");
    expect(review.actions).toEqual(["see_review", "delete"]);
  });

  it("en revisión con el aviso ya publicado: no se edita mientras admin lo revisa", () => {
    const result = state({ status: "pending_review" });
    expect(result.label).toBe("En revisión");
    expect(result.actions).toEqual(["delete"]);
  });

  it("dado de baja por admin: solo eliminar", () => {
    const result = state({ status: "rejected" });
    expect(result.label).toBe("Dado de baja");
    expect(result.actions).toEqual(["delete"]);
  });

  it("destacado mientras `featured_until` sea futuro", () => {
    expect(state({ featuredUntil: at(3) }).isFeatured).toBe(true);
    expect(state({ featuredUntil: at(-1) }).isFeatured).toBe(false);
  });
});

describe("visitas por día", () => {
  it("completa con ceros los días sin visitas, del más viejo al más nuevo", () => {
    const series = dailyViewsSeries(
      [
        { date: "2026-12-08", views: 4 },
        { date: "2026-12-06", views: 2 },
      ],
      now,
      3,
    );
    expect(series).toEqual([
      { date: "2026-12-06", views: 2 },
      { date: "2026-12-07", views: 0 },
      { date: "2026-12-08", views: 4 },
    ]);
  });
});

describe("días", () => {
  it("cuenta los días que faltan redondeando para arriba", () => {
    expect(daysUntil(new Date(now.getTime() + 60 * 60 * 1000), now)).toBe(1);
    expect(daysUntil(at(3), now)).toBe(3);
    expect(daysUntil(at(-2), now)).toBe(0);
  });

  it("cuenta días de calendario de Buenos Aires", () => {
    // 08/12 a las 23:30 y 09/12 a las 00:30 en Buenos Aires: un día de diferencia.
    expect(
      calendarDaysBetween(new Date("2026-12-09T02:30:00Z"), new Date("2026-12-09T03:30:00Z")),
    ).toBe(1);
    expect(calendarDaysBetween(now, now)).toBe(0);
    expect(calendarDaysBetween(now, at(15))).toBe(15);
    expect(calendarDaysBetween(at(2), now)).toBe(-2);
  });
});
