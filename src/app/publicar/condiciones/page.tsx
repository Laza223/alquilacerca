import type { Metadata } from "next";
import { ConditionsStep } from "@/components/publish/steps/conditions-step";
import { loadStep } from "../_lib/context";

export const metadata: Metadata = { title: "Publicar: condiciones", robots: { index: false } };

export default async function ConditionsPage() {
  const { listing } = await loadStep("conditions");
  return (
    <ConditionsStep
      listingId={listing.id}
      propertyType={listing.propertyType}
      initial={{
        priceAmount: listing.priceAmount,
        priceCurrency: listing.priceCurrency ?? "ARS",
        expensesAmount: listing.expensesAmount,
        noExpenses: listing.noExpenses,
        guarantees: listing.guarantees ?? [],
        availableFrom: listing.availableFrom,
        adjustmentMonths: listing.adjustmentMonths,
        adjustmentIndex: listing.adjustmentIndex,
        contractMonths: listing.contractMonths,
        depositMonths: listing.depositMonths,
        advanceMonths: listing.advanceMonths,
      }}
    />
  );
}
