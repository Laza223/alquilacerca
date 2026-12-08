import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/admin/page-header";
import { PricesBoard } from "@/components/admin/prices-board";
import { getDb } from "@/db/client";
import { requireAdmin } from "@/modules/auth/session";
import { getPricingTable } from "@/modules/payments/prices-admin";
import {
  removePlanPriceAction,
  setFeaturedPackAction,
  setPlanFeaturedDaysAction,
  setPlanPriceAction,
} from "./actions";

export const metadata: Metadata = { title: "Planes y precios" };

/** P-74 Planes y precios. */
export default async function PricesPage() {
  await requireAdmin("/admin/precios");
  const table = await getPricingTable(getDb());
  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Planes y precios"
        description="Cambiar un precio afecta a las órdenes nuevas. Las que ya se crearon conservan su monto."
      />
      <PricesBoard
        table={table}
        actions={{
          setPrice: setPlanPriceAction,
          removePrice: removePlanPriceAction,
          setFeaturedDays: setPlanFeaturedDaysAction,
          setPack: setFeaturedPackAction,
        }}
      />
    </div>
  );
}
