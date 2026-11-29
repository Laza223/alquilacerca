import { Text } from "react-email";
import { BaseLayout, emailText } from "./base-layout";

export type ReviewStartedEmailProps = {
  siteUrl: string;
  title: string;
  code: number;
  targetHours: number;
};

export const REVIEW_STARTED_SUBJECT = "Estamos revisando tu aviso";

/** Plantilla `review_started`: el aviso entró en revisión antes de pagar. */
export function ReviewStartedEmail({ siteUrl, title, code, targetHours }: ReviewStartedEmailProps) {
  return (
    <BaseLayout siteUrl={siteUrl} preview="No se te cobró nada">
      <Text style={emailText.heading}>Estamos revisando tu aviso</Text>
      <Text style={emailText.body}>
        Tu aviso «{title}» (código {code}) necesita una revisión antes de publicarse. No se te cobró
        nada.
      </Text>
      <Text style={emailText.body}>
        Te escribimos por acá cuando esté revisado, en general dentro de las {targetHours} horas.
      </Text>
      <Text style={emailText.muted}>Si tenés dudas, respondé este email y te ayudamos.</Text>
    </BaseLayout>
  );
}

ReviewStartedEmail.PreviewProps = {
  siteUrl: "http://localhost:3000",
  title: "Depto 2 ambientes en Centro",
  code: 1001,
  targetHours: 24,
} satisfies ReviewStartedEmailProps;

export default ReviewStartedEmail;
