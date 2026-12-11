import { Text } from "react-email";
import { BaseLayout, EmailButton, emailText } from "./base-layout";

export type ExpiryReminderEmailProps = {
  siteUrl: string;
  title: string;
  code: number;
  /** Fin de la vigencia, ya formateado en hora de Buenos Aires. */
  expiresOn: string;
  /** Pantalla de renovar de ese aviso, relativa al sitio. */
  renewPath: string;
};

export const EXPIRY_REMINDER_SUBJECT = "Tu publicación vence en unos días";

/** Plantilla `expiry_reminder`: unos días antes de vencer, con botón para renovar. */
export function ExpiryReminderEmail({
  siteUrl,
  title,
  code,
  expiresOn,
  renewPath,
}: ExpiryReminderEmailProps) {
  return (
    <BaseLayout siteUrl={siteUrl} preview={`Vence el ${expiresOn}`}>
      <Text style={emailText.heading}>Tu publicación vence el {expiresOn}</Text>
      <Text style={emailText.body}>
        Tu publicación «{title}» (número {code}) deja de mostrarse el {expiresOn}. Si todavía no la
        alquilaste, renovala y los días se suman a los que le quedan.
      </Text>
      <EmailButton href={`${siteUrl}${renewPath}`}>Renovar mi publicación</EmailButton>
      <Text style={emailText.muted}>
        Si ya lo alquilaste, marcalo como alquilado desde tu cuenta y no te escribimos más por esta
        publicación.
      </Text>
    </BaseLayout>
  );
}

ExpiryReminderEmail.PreviewProps = {
  siteUrl: "http://localhost:3000",
  title: "Depto 2 ambientes en Centro",
  code: 1001,
  expiresOn: "11 de diciembre de 2026",
  renewPath: "/mi-cuenta/avisos/00000000-0000-0000-0000-000000000000/renovar",
} satisfies ExpiryReminderEmailProps;

export default ExpiryReminderEmail;
