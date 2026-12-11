/**
 * Pedidos de baja de servicio (Ley 24.240, art. 10 ter): un aviso o la cuenta entera, sin sesión.
 * Se guardan junto a los arrepentimientos, con código `BAJA-`. Enviar el pedido no da de baja nada:
 * el formulario no prueba quién pide, así que admin confirma la identidad y hace la baja a mano.
 */
import { createElement } from "react";
import { z } from "zod";
import {
  AdminWithdrawalReceivedEmail,
  adminCancellationReceivedSubject,
} from "@/emails/admin-withdrawal-received";
import {
  CancellationReceivedEmail,
  cancellationReceivedSubject,
} from "@/emails/cancellation-received";
import { sendEmail } from "@/modules/notifications/send-email";
import { ACCOUNT_CANCELLATION } from "./cancellation-execute";
import {
  registerRequest,
  requestFieldErrors,
  type WithdrawalDeps,
  type WithdrawalResult,
} from "./withdrawals";

export const isCancellationCode = (code: string) => code.startsWith("BAJA-");

export const cancellationSchema = z
  .object({
    fullName: z.string().trim().min(3, "Escribí tu nombre y apellido.").max(120),
    email: z.email("Revisá el email.").max(200),
    scope: z.enum(["listing", "account"], "Elegí qué querés dar de baja."),
    listingCode: z.string().trim().max(20).optional(),
    comment: z
      .string()
      .trim()
      .max(1000)
      .optional()
      .transform((value) => (value ? value : null)),
    turnstileToken: z.string().max(2048).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.scope === "listing" && !/^\d{1,9}$/.test(data.listingCode ?? "")) {
      ctx.addIssue({
        code: "custom",
        path: ["listingCode"],
        message: "Escribí el número de la propiedad (solo números).",
      });
    }
  });

export async function submitCancellation(
  deps: WithdrawalDeps,
  input: unknown,
  context: { ip?: string | null; now?: Date } = {},
): Promise<WithdrawalResult> {
  const parsed = cancellationSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: "invalid", fieldErrors: requestFieldErrors(parsed.error) };
  }
  const data = parsed.data;
  const referenceText =
    data.scope === "listing" ? `Baja del aviso ${data.listingCode}` : ACCOUNT_CANCELLATION;
  const registered = await registerRequest(
    deps,
    "BAJA",
    { ...data, phone: null, referenceText },
    context,
  );
  if (!registered.ok) return registered;
  const { code, email } = registered;

  try {
    await sendEmail(deps.db, deps.transport, {
      template: "cancellation_received",
      to: email,
      subject: cancellationReceivedSubject(code),
      react: createElement(CancellationReceivedEmail, {
        siteUrl: deps.siteUrl,
        fullName: data.fullName,
        requestCode: code,
        referenceText,
      }),
    });
    for (const admin of deps.adminEmails) {
      await sendEmail(deps.db, deps.transport, {
        template: "admin_review_needed",
        to: admin,
        subject: adminCancellationReceivedSubject(code),
        react: createElement(AdminWithdrawalReceivedEmail, {
          siteUrl: deps.siteUrl,
          requestCode: code,
          fullName: data.fullName,
          email,
          phone: null,
          referenceText,
          comment: data.comment,
          kind: "cancellation",
        }),
      });
    }
  } catch (error) {
    console.error("No se pudieron mandar los emails de baja", error);
  }
  return { ok: true, code };
}
