import { Text } from "react-email";
import type { RejectionReason } from "@/modules/moderation/labels";
import { BaseLayout, emailText } from "./base-layout";

export type ListingRejectedEmailProps = {
  siteUrl: string;
  title: string;
  code: number;
  reason: RejectionReason;
  /** Mensaje que admin escribió para el dueño. Opcional. */
  message?: string | null;
  /** El aviso nunca se pagó. */
  neverPaid: boolean;
};

export const LISTING_REJECTED_SUBJECT = "Tu publicación no se publicó";
export const LISTING_REMOVED_SUBJECT = "Dimos de baja tu publicación";

/** Lo que lee el dueño según el motivo. */
export const REJECTION_REASON_FOR_OWNER: Record<RejectionReason, string> = {
  broker:
    "Detectamos que la publicación es de una inmobiliaria o de un intermediario. AlquilaCerca es solo para dueños que alquilan directo, sin inmobiliarias.",
  fake: "No pudimos confirmar que la propiedad o los datos de la publicación sean reales.",
  duplicate: "La publicación repite otra, o se usó para publicar una propiedad distinta.",
  prohibited_content: "La publicación tiene contenido que no está permitido en el sitio.",
  other: "La publicación no cumple con las reglas del sitio.",
};

/** Plantilla `listing_rejected`: admin rechazó el aviso o lo dio de baja. */
export function ListingRejectedEmail({
  siteUrl,
  title,
  code,
  reason,
  message,
  neverPaid,
}: ListingRejectedEmailProps) {
  return (
    <BaseLayout siteUrl={siteUrl} preview={REJECTION_REASON_FOR_OWNER[reason]}>
      <Text style={emailText.heading}>
        {neverPaid ? LISTING_REJECTED_SUBJECT : LISTING_REMOVED_SUBJECT}
      </Text>
      <Text style={emailText.body}>
        Revisamos tu publicación «{title}» (número {code}) y no la vamos a mostrar en AlquilaCerca.
      </Text>
      <Text style={emailText.body}>{REJECTION_REASON_FOR_OWNER[reason]}</Text>
      {message ? <Text style={emailText.body}>{message}</Text> : null}
      {neverPaid ? <Text style={emailText.body}>No se te cobró nada.</Text> : null}
      <Text style={emailText.muted}>
        Si creés que es un error, respondé este email contándonos por qué y la volvemos a revisar.
      </Text>
    </BaseLayout>
  );
}

ListingRejectedEmail.PreviewProps = {
  siteUrl: "http://localhost:3000",
  title: "Depto 2 ambientes en Centro",
  code: 1001,
  reason: "broker",
  message: null,
  neverPaid: true,
} satisfies ListingRejectedEmailProps;

export default ListingRejectedEmail;
