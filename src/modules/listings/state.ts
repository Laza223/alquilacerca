/**
 * Ciclo de vida de un aviso (ver docs/designs/flujos.md, "1. Ciclo de vida de un aviso").
 * Toda transición de estado pasa por acá: lo que no está en la tabla no se puede hacer.
 */
export const LISTING_STATUSES = [
  "draft",
  "pending_review",
  "pending_payment",
  "active",
  "paused",
  "rented",
  "expired",
  "rejected",
] as const;

export type ListingStatus = (typeof LISTING_STATUSES)[number];

/** Quién provoca el cambio: el dueño, el sistema (controles, pagos, vencimientos) o admin. */
export type TransitionActor = "owner" | "system" | "admin";

type Transition = {
  from: readonly ListingStatus[];
  to: ListingStatus;
  actors: readonly TransitionActor[];
};

const NOT_REJECTED = LISTING_STATUSES.filter((status) => status !== "rejected");

/** La tabla "Transiciones" de flujos.md, tal cual. */
export const LISTING_TRANSITIONS: readonly Transition[] = [
  { from: ["draft"], to: "pending_payment", actors: ["owner"] },
  { from: ["draft"], to: "pending_review", actors: ["system"] },
  { from: ["pending_review"], to: "pending_payment", actors: ["admin"] },
  { from: ["pending_review"], to: "active", actors: ["admin"] },
  { from: ["pending_payment"], to: "active", actors: ["system"] },
  { from: ["active"], to: "paused", actors: ["owner"] },
  { from: ["paused"], to: "active", actors: ["owner"] },
  { from: ["active", "paused"], to: "rented", actors: ["owner"] },
  { from: ["rented"], to: "active", actors: ["owner"] },
  { from: ["active", "paused"], to: "expired", actors: ["system"] },
  { from: ["expired"], to: "active", actors: ["system"] },
  { from: ["active"], to: "pending_review", actors: ["system", "admin"] },
  { from: NOT_REJECTED, to: "rejected", actors: ["admin"] },
];

export function canTransition(
  from: ListingStatus,
  to: ListingStatus,
  actor: TransitionActor,
): boolean {
  return LISTING_TRANSITIONS.some(
    (transition) =>
      transition.to === to && transition.from.includes(from) && transition.actors.includes(actor),
  );
}

export class InvalidTransitionError extends Error {
  constructor(
    readonly from: ListingStatus,
    readonly to: ListingStatus,
    readonly actor: TransitionActor,
  ) {
    super(`Transición no permitida: ${from} → ${to} (${actor})`);
    this.name = "InvalidTransitionError";
  }
}

export function assertTransition(
  from: ListingStatus,
  to: ListingStatus,
  actor: TransitionActor,
): void {
  if (!canTransition(from, to, actor)) throw new InvalidTransitionError(from, to, actor);
}

/** Estados en los que el dueño edita un aviso ya publicado (M5, ver edit.ts). */
export const EDITABLE_STATUSES = ["active", "paused", "rented", "expired"] as const;

/** Un aviso que ya salió publicado y el dueño puede editar: no está en revisión ni eliminado. */
export function isEditablePublished(row: {
  status: ListingStatus;
  publishedAt: Date | null;
  deletedAt: Date | null;
}): boolean {
  return (
    row.publishedAt !== null &&
    row.deletedAt === null &&
    (EDITABLE_STATUSES as readonly ListingStatus[]).includes(row.status)
  );
}
