import { PawPrint, ShieldCheck } from "lucide-react";
import { GUARANTEE_LABELS, type Guarantee } from "@/modules/listings/labels";

type ConditionChipsProps = {
  petsAllowed: boolean | null;
  guarantees: Guarantee[];
};

/** Hasta dos condiciones de la tarjeta: mascotas y garantía. "Sin expensas" ya sale bajo el precio. */
export function ConditionChips({ petsAllowed, guarantees }: ConditionChipsProps) {
  const items: { icon: typeof PawPrint; label: string }[] = [];
  if (petsAllowed) items.push({ icon: PawPrint, label: "Acepta mascotas" });
  const guarantee = guarantees.find((g) => g !== "negotiable") ?? guarantees[0];
  if (guarantee) items.push({ icon: ShieldCheck, label: GUARANTEE_LABELS[guarantee] });
  if (!items.length) return null;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Condiciones">
      {items.slice(0, 3).map(({ icon: Icon, label }) => (
        <li
          key={label}
          className="inline-flex h-7 items-center gap-1 rounded-full border border-border bg-surface px-2.5 type-caption font-normal text-text-muted"
        >
          <Icon className="size-3.5" aria-hidden />
          {label}
        </li>
      ))}
    </ul>
  );
}
