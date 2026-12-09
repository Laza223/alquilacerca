import { Text } from "react-email";
import { BaseLayout, EmailButton, emailText } from "./base-layout";

export type ListingExpiredEmailProps = {
  siteUrl: string;
  title: string;
  code: number;
};

export const LISTING_EXPIRED_SUBJECT = "Tu aviso venció";

/** Plantilla `listing_expired`: terminó la vigencia del aviso. */
export function ListingExpiredEmail({ siteUrl, title, code }: ListingExpiredEmailProps) {
  return (
    <BaseLayout siteUrl={siteUrl} preview="Ya no se muestra en AlquilaCerca">
      <Text style={emailText.heading}>Tu aviso venció</Text>
      <Text style={emailText.body}>
        Tu aviso «{title}» (código {code}) terminó su vigencia y dejó de mostrarse.
      </Text>
      <Text style={emailText.body}>
        Si todavía no lo alquilaste, vas a poder renovarlo desde tu cuenta para que vuelva a
        publicarse.
      </Text>
      <EmailButton href={`${siteUrl}/mi-cuenta`}>Ir a mi cuenta</EmailButton>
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
