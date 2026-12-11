import { Text } from "react-email";
import { BaseLayout, EmailButton, emailText } from "./base-layout";

export type DraftResumeEmailProps = { siteUrl: string; resumeUrl: string };

export const DRAFT_RESUME_SUBJECT = "Tu publicación quedó guardada en AlquilaCerca";

/** Plantilla `draft_resume`: después de iniciar sesión con un borrador abierto. */
export function DraftResumeEmail({ siteUrl, resumeUrl }: DraftResumeEmailProps) {
  return (
    <BaseLayout siteUrl={siteUrl} preview="Seguí con tu publicación desde cualquier dispositivo">
      <Text style={emailText.heading}>Tu publicación quedó guardada</Text>
      <Text style={emailText.body}>
        Podés seguir cargándola cuando quieras, desde este o desde otro dispositivo.
      </Text>
      <EmailButton href={resumeUrl}>Seguir con mi publicación</EmailButton>
      <Text style={emailText.muted}>
        Para abrirla vas a tener que entrar con este mismo email. Si no empezaste a publicar una
        propiedad, ignorá este mensaje.
      </Text>
    </BaseLayout>
  );
}

DraftResumeEmail.PreviewProps = {
  siteUrl: "http://localhost:3000",
  resumeUrl: "http://localhost:3000/publicar/retomar/ejemplo",
} satisfies DraftResumeEmailProps;

export default DraftResumeEmail;
