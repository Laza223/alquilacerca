/**
 * Plata: siempre enteros. `$450.000` en pesos y `US$ 650` en dólares (DESIGN.md, "Formatos").
 */
export type Currency = "ARS" | "USD";

function groupThousands(value: bigint): string {
  return value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function toIntegerAmount(amount: number | bigint): bigint {
  if (typeof amount === "bigint") return amount;
  if (!Number.isSafeInteger(amount)) {
    throw new Error(`Los montos son enteros; llegó ${amount}`);
  }
  return BigInt(amount);
}

export function formatMoney(amount: number | bigint, currency: Currency = "ARS"): string {
  const value = toIntegerAmount(amount);
  const negative = value < 0n;
  const grouped = groupThousands(negative ? -value : value);
  const sign = negative ? "-" : "";
  return currency === "USD" ? `${sign}US$ ${grouped}` : `${sign}$${grouped}`;
}

/** Lee un monto escrito por una persona ("450.000", "$ 450000") como entero. */
export function parseMoneyInput(input: string): number | null {
  const digits = input.replace(/\D/g, "");
  if (!digits) return null;
  const value = Number(digits);
  return Number.isSafeInteger(value) ? value : null;
}
