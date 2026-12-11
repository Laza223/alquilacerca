import { Text } from "react-email";
import { BaseLayout, EmailButton, emailText } from "./base-layout";

export type ListingExpiredEmailProps = {
  siteUrl: string;
  title: string;
  code: number;
  /** Pantalla de renovar de ese aviso, relativa al sitio. */
  renewPath?: string;
};

export const LISTING_EXPIRED_SUBJECT = "Tu publicación venció";

/** Plantilla `listing_expired`: terminó la vigencia del aviso. */
export function ListingExpiredEmail({
  siteUrl,
  title,
  code,
  renewPath = "/mi-cuenta/avisos",
}: ListingExpiredEmailProps) {
  return (
    <BaseLayout siteUrl={siteUrl} preview="Ya no se muestra en AlquilaCerca">
      <Text style={emailText.heading}>Tu publicación venció</Text>
      <Text style={emailText.body}>
        Tu publicación «{title}» (número {code}) terminó su vigencia y dejó de mostrarse.
      </Text>
      <Text style={emailText.body}>
        Si todavía no lo alquilaste, renovalo y vuelve a publicarse apenas se apruebe el pago.
      </Text>
      <EmailButton href={`${siteUrl}${renewPath}`}>Renovar mi publicación</EmailButton>
      <Text style={emailText.muted}>Si ya lo alquilaste, no tenés que hacer nada.</Text>
    </BaseLayout>
  );
}

ListingExpiredEmail.PreviewProps = {
  siteUrl: "http://localhost:3000",
  title: "Depto 2 ambientes en Centro",
  code: 1001,
} satisfies ListingExpiredEmailProps;

export default ListingExpiredEmail;
