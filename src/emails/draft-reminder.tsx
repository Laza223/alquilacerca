import { Text } from "react-email";
import { BaseLayout, EmailButton, emailText } from "./base-layout";

export type DraftReminderEmailProps = { siteUrl: string; resumeUrl: string };

export const DRAFT_REMINDER_SUBJECT = "Te falta poco para publicar tu propiedad";

/** Plantilla `draft_reminder`: borrador sin actividad. */
export function DraftReminderEmail({ siteUrl, resumeUrl }: DraftReminderEmailProps) {
  return (
    <BaseLayout siteUrl={siteUrl} preview="Tu publicación te está esperando">
      <Text style={emailText.heading}>Tu publicación quedó a mitad de camino</Text>
      <Text style={emailText.body}>
        Guardamos todo lo que cargaste. Seguí desde donde lo dejaste: te lleva un par de minutos.
      </Text>
      <EmailButton href={resumeUrl}>Seguir con mi publicación</EmailButton>
      <Text style={emailText.muted}>
        Los borradores sin actividad se borran después de un tiempo, junto con sus fotos.
      </Text>
    </BaseLayout>
  );
}

DraftReminderEmail.PreviewProps = {
  siteUrl: "http://localhost:3000",
  resumeUrl: "http://localhost:3000/publicar/retomar/ejemplo",
} satisfies DraftReminderEmailProps;

export default DraftReminderEmail;
