import { Text } from "react-email";
import { BaseLayout, EmailButton, emailText } from "./base-layout";
import { WithdrawalRight } from "./withdrawal-right";

export type ListingPublishedEmailProps = {
  siteUrl: string;
  title: string;
  code: number;
  /** Dirección de la ficha, relativa al sitio. */
  path: string;
  /** Fin de la vigencia, ya formateado en hora de Buenos Aires. */
  expiresOn: string;
};

export const LISTING_PUBLISHED_SUBJECT = "Tu publicación ya está en línea";

/** Plantilla `listing_published`: el pago se aprobó y el aviso salió publicado. */
export function ListingPublishedEmail({
  siteUrl,
  title,
  code,
  path,
  expiresOn,
}: ListingPublishedEmailProps) {
  return (
    <BaseLayout siteUrl={siteUrl} preview="Ya la pueden ver los inquilinos">
      <Text style={emailText.heading}>Tu publicación ya está en línea</Text>
      <Text style={emailText.body}>
        Recibimos tu pago. Tu publicación «{title}» (número {code}) ya aparece en AlquilaCerca y los
        inquilinos te van a escribir directo a tu WhatsApp.
      </Text>
      <EmailButton href={`${siteUrl}${path}`}>Ver mi publicación</EmailButton>
      <Text style={emailText.body}>Queda publicada hasta el {expiresOn}.</Text>
      <Text style={emailText.muted}>
        Compartila en tus redes y grupos de la zona para que la vean más personas.
      </Text>
      <WithdrawalRight siteUrl={siteUrl} />
    </BaseLayout>
  );
}

ListingPublishedEmail.PreviewProps = {
  siteUrl: "http://localhost:3000",
  title: "Depto 2 ambientes en Centro",
  code: 1001,
  path: "/propiedad/depto-2-ambientes-lujan-centro-1001",
  expiresOn: "29 de diciembre de 2026",
} satisfies ListingPublishedEmailProps;

export default ListingPublishedEmail;
