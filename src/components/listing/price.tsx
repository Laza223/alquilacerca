import { cn } from "cn";
import { formatMoney, type Currency } from "@/lib/money";

type PriceProps = {
  amount: number;
  currency: Currency;
  expensesAmount: number | null;
  noExpenses: boolean;
  size?: "card" | "page";
  className?: string;
};

export function expensesText(expensesAmount: number | null, noExpenses: boolean): string | null {
  if (noExpenses) return "Sin expensas";
  return expensesAmount ? `+ ${formatMoney(expensesAmount, "ARS")} de expensas` : null;
}

/** Precio con números de ancho fijo y expensas debajo, en gris. */
export function Price({
  amount,
  currency,
  expensesAmount,
  noExpenses,
  size = "card",
  className,
}: PriceProps) {
  const expenses = expensesText(expensesAmount, noExpenses);
  return (
    <div className={cn("flex flex-col", className)}>
      <p
        className={cn(
          "text-text tabular-nums",
          size === "page" ? "type-price" : "type-h3 font-sans font-bold",
        )}
      >
        {formatMoney(amount, currency)}
        <span className="sr-only"> por mes</span>
      </p>
      {expenses && <p className="type-small text-text-muted tabular-nums">{expenses}</p>}
    </div>
  );
}
