import { describe, expect, it } from "vitest";
import { listingStatus } from "@/db/schema";
import {
  assertTransition,
  canTransition,
  InvalidTransitionError,
  LISTING_STATUSES,
} from "@/modules/listings/state";

describe("ciclo de vida de un aviso", () => {
  it("usa los mismos estados que la base", () => {
    expect([...LISTING_STATUSES]).toEqual(listingStatus.enumValues);
  });

  it("un borrador pasa a pagar si lo confirma el dueño, o a revisión si lo manda el sistema", () => {
    expect(canTransition("draft", "pending_payment", "owner")).toBe(true);
    expect(canTransition("draft", "pending_review", "system")).toBe(true);
    expect(canTransition("draft", "pending_review", "owner")).toBe(false);
    expect(canTransition("draft", "active", "owner")).toBe(false);
    expect(canTransition("draft", "active", "system")).toBe(false);
  });

  it("un aviso en revisión nunca pasa a publicado sin admin ni a pagar sin admin", () => {
    expect(canTransition("pending_review", "pending_payment", "owner")).toBe(false);
    expect(canTransition("pending_review", "pending_payment", "system")).toBe(false);
    expect(canTransition("pending_review", "pending_payment", "admin")).toBe(true);
    expect(canTransition("pending_review", "active", "system")).toBe(false);
  });

  it("solo un pago (el sistema) publica un aviso que estaba por pagar", () => {
    expect(canTransition("pending_payment", "active", "system")).toBe(true);
    expect(canTransition("pending_payment", "active", "owner")).toBe(false);
  });

  it("admin puede rechazar desde cualquier estado salvo rechazado", () => {
    for (const status of LISTING_STATUSES) {
      expect(canTransition(status, "rejected", "admin")).toBe(status !== "rejected");
    }
  });

  it("assertTransition lanza un error con el detalle", () => {
    expect(() => assertTransition("draft", "pending_payment", "owner")).not.toThrow();
    expect(() => assertTransition("rejected", "active", "admin")).toThrow(InvalidTransitionError);
  });
});
