import { Badge, HighlightBadge } from "@/components/ui/badge";
import type { OwnerListingState, OwnerPhase } from "@/modules/listings/owner";

const VARIANT: Record<OwnerPhase, "published" | "neutral" | "removed"> = {
  draft: "neutral",
  pending_review: "neutral",
  pending_payment: "neutral",
  active: "published",
  paused: "neutral",
  rented: "neutral",
  expired: "neutral",
  rejected: "removed",
};

/** Estado del aviso en palabras (P-50), con "Destacado" si corresponde. */
export function OwnerStatusBadge({ state }: { state: OwnerListingState }) {
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <Badge variant={VARIANT[state.phase]} data-testid="owner-status">
        {state.label}
      </Badge>
      {state.isFeatured && state.visible ? <HighlightBadge label="Destacado" /> : null}
    </span>
  );
}

/** "Quedan 12 días", "Vence hoy" o nada si el aviso no se publicó. */
export function daysLeftText(state: OwnerListingState): string | null {
  if (state.daysLeft === null) return null;
  if (state.phase === "expired" || state.phase === "rejected") return null;
  if (state.daysLeft === 0) return "Vence hoy";
  return state.daysLeft === 1 ? "Queda 1 día" : `Quedan ${state.daysLeft} días`;
}
