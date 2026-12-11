import { Text } from "react-email";
import { BaseLayout, EmailButton, emailText } from "./base-layout";
import { WithdrawalRight } from "./withdrawal-right";

export type ListingRenewedEmailProps = {
  siteUrl: string;
  title: string;
  code: number;
  /** Panel del aviso, relativo al sitio. */
  panelPath: string;
  /** Nuevo fin de la vigencia, ya formateado en hora de Buenos Aires. */
  expiresOn: string;
  /** El aviso se ve en el catálogo después de renovar (no está pausado ni alquilado). */
  visible: boolean;
};

export const LISTING_RENEWED_SUBJECT = "Renovaste tu publicación";

/** Plantilla `listing_renewed`: se aprobó el pago de una renovación. */
export function ListingRenewedEmail({
  siteUrl,
  title,
  code,
  panelPath,
  expiresOn,
  visible,
}: ListingRenewedEmailProps) {
  return (
    <BaseLayout siteUrl={siteUrl} preview={`Ahora vence el ${expiresOn}`}>
      <Text style={emailText.heading}>Renovaste tu publicación</Text>
      <Text style={emailText.body}>
        Recibimos tu pago. Tu publicación «{title}» (número {code}) ahora vence el {expiresOn}.
      </Text>
      {visible ? (
        <Text style={emailText.body}>Ya está en línea y los inquilinos la pueden ver.</Text>
      ) : (
        <Text style={emailText.body}>
          Tu publicación está pausada o marcada como alquilada: volvé a publicarla desde tu cuenta
          cuando quieras.
        </Text>
      )}
      <EmailButton href={`${siteUrl}${panelPath}`}>Ver mi publicación</EmailButton>
      <WithdrawalRight siteUrl={siteUrl} />
    </BaseLayout>
  );
}

ListingRenewedEmail.PreviewProps = {
  siteUrl: "http://localhost:3000",
  title: "Depto 2 ambientes en Centro",
  code: 1001,
  panelPath: "/mi-cuenta/avisos/00000000-0000-0000-0000-000000000000",
  expiresOn: "29 de enero de 2027",
  visible: true,
} satisfies ListingRenewedEmailProps;

export default ListingRenewedEmail;
