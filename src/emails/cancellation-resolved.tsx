import { Text } from "react-email";
import { BaseLayout, emailText } from "./base-layout";

export type CancellationResolvedEmailProps = {
  siteUrl: string;
  fullName: string;
  requestCode: string;
  decision: "approved" | "rejected";
  /** Lo que escribió admin para la persona, si escribió algo. */
  message?: string | null;
};

export function cancellationResolvedSubject(
  requestCode: string,
  decision: "approved" | "rejected",
) {
  return decision === "approved"
    ? `Constancia de baja (${requestCode})`
    : `Sobre tu pedido de baja (${requestCode})`;
}

/** Plantilla `cancellation_resolved`: constancia de la baja, o por qué no se pudo hacer. */
export function CancellationResolvedEmail({
  siteUrl,
  fullName,
  requestCode,
  decision,
  message,
}: CancellationResolvedEmailProps) {
  const done = decision === "approved";
  const title = done ? "Hicimos la baja" : "No pudimos hacer la baja";
  return (
    <BaseLayout siteUrl={siteUrl} preview={title}>
      <Text style={emailText.heading}>{title}</Text>
      <Text style={emailText.body}>
        Hola, {fullName}. Te respondemos el pedido de baja {requestCode}.
      </Text>
      {done ? (
        <Text style={emailText.body}>
          Ya está dado de baja y no se te va a cobrar nada más. Guardamos solo lo que la ley nos
          obliga a conservar, como explica la política de privacidad.
        </Text>
      ) : null}
      {message ? <Text style={emailText.body}>{message}</Text> : null}
      <Text style={emailText.muted}>
        {done
          ? "Si tenés dudas, respondé este email."
          : "Si creés que es un error, respondé este email y lo revisamos."}
      </Text>
    </BaseLayout>
  );
}

CancellationResolvedEmail.PreviewProps = {
  siteUrl: "http://localhost:3000",
  fullName: "Ana Prueba",
  requestCode: "BAJA-7K2M9P",
  decision: "approved",
} satisfies CancellationResolvedEmailProps;

export default CancellationResolvedEmail;
