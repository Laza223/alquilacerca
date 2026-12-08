import { Badge } from "@/components/ui/badge";
import type { ListingStatus } from "@/modules/listings/state";
import { LISTING_STATUS_LABELS, LISTING_STATUS_TONE } from "@/modules/moderation/labels";

export function ListingStatusBadge({ status }: { status: ListingStatus }) {
  return <Badge variant={LISTING_STATUS_TONE[status]}>{LISTING_STATUS_LABELS[status]}</Badge>;
}
