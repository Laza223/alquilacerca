import { Text } from "react-email";
import { BaseLayout, EmailButton, emailText } from "./base-layout";
import { WithdrawalRight } from "./withdrawal-right";

export type FeaturedActivatedEmailProps = {
  siteUrl: string;
  title: string;
  code: number;
  /** Dirección de la ficha, relativa al sitio. */
  path: string;
  /** Fin del destacado, ya formateado en hora de Buenos Aires. */
  featuredUntilOn: string;
};

export const FEATURED_ACTIVATED_SUBJECT = "Tu publicación ya está destacada";

/** Plantilla `featured_activated`: se aprobó el pago de días destacados. */
export function FeaturedActivatedEmail({
  siteUrl,
  title,
  code,
  path,
  featuredUntilOn,
}: FeaturedActivatedEmailProps) {
  return (
    <BaseLayout siteUrl={siteUrl} preview={`Destacado hasta el ${featuredUntilOn}`}>
      <Text style={emailText.heading}>Tu publicación ya está destacada</Text>
      <Text style={emailText.body}>
        Recibimos tu pago. Tu publicación «{title}» (número {code}) aparece entre las primeras de su zona
        hasta el {featuredUntilOn}.
      </Text>
      <EmailButton href={`${siteUrl}${path}`}>Ver mi publicación</EmailButton>
      <WithdrawalRight siteUrl={siteUrl} />
    </BaseLayout>
  );
}

FeaturedActivatedEmail.PreviewProps = {
  siteUrl: "http://localhost:3000",
  title: "Depto 2 ambientes en Centro",
  code: 1001,
  path: "/propiedad/depto-2-ambientes-lujan-centro-1001",
  featuredUntilOn: "18 de diciembre de 2026",
} satisfies FeaturedActivatedEmailProps;

export default FeaturedActivatedEmail;
