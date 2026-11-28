/**
 * Teléfonos argentinos (docs/designs/moderacion-y-privacidad.md, "Teléfonos argentinos").
 * Todo teléfono se guarda como `+549` + código de área sin el 0 + número sin el 15.
 */

export const PHONE_ERROR_MESSAGE =
  "Revisá el teléfono: va con código de área, sin 0 y sin 15. Por ejemplo: 2323 123456";

export type PhoneResult = { ok: true; e164: string } | { ok: false; error: string };

/** Largos posibles del código de área, para encontrar el 15 que le sigue. */
function areaCodeLengthsFor(digits: string): number[] {
  // Buenos Aires (11) es el único código de 2 dígitos. El resto son de 3 o 4.
  return digits.startsWith("11") ? [2] : [4, 3];
}

export function normalizeArPhone(input: string): PhoneResult {
  // 1. Quitar todo lo que no sea dígito.
  let digits = input.replace(/\D/g, "");

  // Prefijo internacional marcado con 00.
  if (digits.startsWith("0054")) digits = digits.slice(2);

  // 2. Quitar el prefijo de país 54 y el 9 de celular si vienen.
  if (digits.startsWith("54") && digits.length >= 12) {
    digits = digits.slice(2);
    if (digits.startsWith("9") && digits.length >= 11) digits = digits.slice(1);
  }

  // 3. Quitar el 0 inicial del código de área.
  if (digits.startsWith("0")) digits = digits.slice(1);

  // 4. Quitar el 15 que sigue al código de área.
  if (digits.length === 12) {
    for (const length of areaCodeLengthsFor(digits)) {
      if (digits.slice(length, length + 2) === "15") {
        digits = digits.slice(0, length) + digits.slice(length + 2);
        break;
      }
    }
  }

  // 5. Tienen que quedar 10 dígitos. Los códigos de área empiezan con 2 o 3,
  //    salvo el 11 de Buenos Aires (un número que empieza con 15 no trae código de área).
  if (!/^(11\d{8}|[23]\d{9})$/.test(digits)) return { ok: false, error: PHONE_ERROR_MESSAGE };

  return { ok: true, e164: `+549${digits}` };
}

/** Enlace de WhatsApp para un teléfono ya normalizado. */
export function whatsappUrl(e164: string, text?: string): string {
  const base = `https://wa.me/${e164.replace(/^\+/, "")}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}
