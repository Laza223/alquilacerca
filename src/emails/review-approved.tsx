import { Text } from "react-email";
import { BaseLayout, EmailButton, emailText } from "./base-layout";

export type ReviewApprovedEmailProps = {
  siteUrl: string;
  title: string;
  code: number;
  /**
   * `can_pay`: se aprobó antes de pagar y el dueño ya puede elegir plan.
   * `republished`: el aviso ya estaba publicado y vuelve al catálogo.
   */
  kind: "can_pay" | "republished";
  /** Enlace para seguir desde cualquier dispositivo (`can_pay`). */
  continueUrl?: string;
  /** Nueva fecha de vencimiento (`republished`). */
  expiresOn?: string;
  listingUrl?: string;
};

export function reviewApprovedSubject(kind: ReviewApprovedEmailProps["kind"]) {
  return kind === "can_pay"
    ? "Tu publicación ya se puede publicar"
    : "Tu publicación volvió a estar en línea";
}

/** Plantilla `review_approved`: admin aprobó la revisión. */
export function ReviewApprovedEmail({
  siteUrl,
  title,
  code,
  kind,
  continueUrl,
  expiresOn,
  listingUrl,
}: ReviewApprovedEmailProps) {
  if (kind === "republished") {
    return (
      <BaseLayout siteUrl={siteUrl} preview="Ya se ve de nuevo en AlquilaCerca">
        <Text style={emailText.heading}>Tu publicación volvió a estar en línea</Text>
        <Text style={emailText.body}>
          Revisamos tu publicación «{title}» (número {code}) y ya se ve de nuevo en AlquilaCerca.
        </Text>
        {expiresOn ? (
          <Text style={emailText.body}>
            Le sumamos el tiempo que estuvo oculto: ahora vence el {expiresOn}.
          </Text>
        ) : null}
        {listingUrl ? <EmailButton href={listingUrl}>Ver mi publicación</EmailButton> : null}
        <Text style={emailText.muted}>Si tenés dudas, respondé este email.</Text>
      </BaseLayout>
    );
  }
  return (
    <BaseLayout siteUrl={siteUrl} preview="Te falta el último paso">
      <Text style={emailText.heading}>Tu publicación ya se puede publicar</Text>
      <Text style={emailText.body}>
        Revisamos tu publicación «{title}» (número {code}) y está todo bien. Te falta el último paso
        para que salga al aire.
      </Text>
      {continueUrl ? <EmailButton href={continueUrl}>Publicar</EmailButton> : null}
      <Text style={emailText.muted}>
        El enlace te pide ingresar con la misma cuenta con la que cargaste la publicación.
      </Text>
    </BaseLayout>
  );
}

ReviewApprovedEmail.PreviewProps = {
  siteUrl: "http://localhost:3000",
  title: "Depto 2 ambientes en Centro",
  code: 1001,
  kind: "can_pay",
  continueUrl: "http://localhost:3000/publicar/retomar/ejemplo",
} satisfies ReviewApprovedEmailProps;

export default ReviewApprovedEmail;
