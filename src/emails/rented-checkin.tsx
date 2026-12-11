import { Text } from "react-email";
import { BaseLayout, EmailButton, emailText } from "./base-layout";

export type RentedCheckinEmailProps = {
  siteUrl: string;
  title: string;
  code: number;
  yesUrl: string;
  noUrl: string;
};

export const RENTED_CHECKIN_SUBJECT = "¿Ya alquilaste tu propiedad?";

/**
 * Plantilla `rented_checkin`: "¿Ya lo alquilaste?". Sale cuando alguien reporta "ya está
 * alquilado" (M4) y cada 15 días con el aviso publicado (M5). Los dos enlaces funcionan sin
 * iniciar sesión y abren una página con un botón para confirmar.
 */
export function RentedCheckinEmail({
  siteUrl,
  title,
  code,
  yesUrl,
  noUrl,
}: RentedCheckinEmailProps) {
  return (
    <BaseLayout siteUrl={siteUrl} preview="Contanos si tu propiedad sigue disponible">
      <Text style={emailText.heading}>¿Ya alquilaste tu propiedad?</Text>
      <Text style={emailText.body}>
        Queremos que tu publicación «{title}» (número {code}) muestre si sigue disponible, así no te
        escriben de más.
      </Text>
      <EmailButton href={yesUrl}>Sí, ya lo alquilé</EmailButton>
      <EmailButton href={noUrl}>Todavía no</EmailButton>
      <Text style={emailText.muted}>
        Cada enlace abre una página donde confirmás con un toque. No hace falta iniciar sesión.
      </Text>
    </BaseLayout>
  );
}

RentedCheckinEmail.PreviewProps = {
  siteUrl: "http://localhost:3000",
  title: "Depto 2 ambientes en Centro",
  code: 1001,
  yesUrl: "http://localhost:3000/a/ejemplo-si",
  noUrl: "http://localhost:3000/a/ejemplo-no",
} satisfies RentedCheckinEmailProps;

export default RentedCheckinEmail;
