import { Text } from "react-email";
import { BaseLayout, emailText } from "./base-layout";

export type ReviewStartedEmailProps = {
  siteUrl: string;
  title: string;
  code: number;
  targetHours: number;
  /** Antes de pagar (por defecto) o por una edición de un aviso ya publicado. */
  origin?: "pre_payment" | "edit";
};

export const REVIEW_STARTED_SUBJECT = "Estamos revisando tu aviso";

/** Plantilla `review_started`: el aviso entró en revisión antes de pagar o por una edición. */
export function ReviewStartedEmail({
  siteUrl,
  title,
  code,
  targetHours,
  origin = "pre_payment",
}: ReviewStartedEmailProps) {
  const edited = origin === "edit";
  return (
    <BaseLayout
      siteUrl={siteUrl}
      preview={edited ? "Lo volvemos a mostrar apenas lo revisemos" : "No se te cobró nada"}
    >
      <Text style={emailText.heading}>Estamos revisando tu aviso</Text>
      {edited ? (
        <Text style={emailText.body}>
          Cambiaste datos de tu aviso «{title}» (código {code}) que revisamos antes de volver a
          mostrarlo. Mientras tanto no aparece en AlquilaCerca. Cuando lo aprobemos, se le suma a la
          vigencia el tiempo que estuvo en revisión.
        </Text>
      ) : (
        <Text style={emailText.body}>
          Tu aviso «{title}» (código {code}) necesita una revisión antes de publicarse. No se te
          cobró nada.
        </Text>
      )}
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
