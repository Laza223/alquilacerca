import { Text } from "react-email";
import { BaseLayout, emailText } from "./base-layout";

export type WithdrawalResolvedEmailProps = {
  siteUrl: string;
  fullName: string;
  requestCode: string;
  decision: "approved" | "rejected";
  /** Lo que escribió admin para la persona, si escribió algo. */
  message?: string | null;
};

export function withdrawalResolvedSubject(requestCode: string) {
  return `Respuesta a tu pedido de arrepentimiento (${requestCode})`;
}

/** Plantilla `withdrawal_resolved`: admin aprobó o rechazó el pedido de arrepentimiento. */
export function WithdrawalResolvedEmail({
  siteUrl,
  fullName,
  requestCode,
  decision,
  message,
}: WithdrawalResolvedEmailProps) {
  const approved = decision === "approved";
  return (
    <BaseLayout
      siteUrl={siteUrl}
      preview={approved ? "Aprobamos tu pedido" : "No pudimos aprobar tu pedido"}
    >
      <Text style={emailText.heading}>
        {approved ? "Aprobamos tu pedido" : "No pudimos aprobar tu pedido"}
      </Text>
      <Text style={emailText.body}>
        Hola, {fullName}. Te respondemos el pedido de arrepentimiento {requestCode}.
      </Text>
      {approved ? (
        <>
          <Text style={emailText.body}>
            Te devolvemos el pago por Mercado Pago, al mismo medio con el que pagaste. Según tu
            banco o tarjeta, puede tardar unos días en verse.
          </Text>
          <Text style={emailText.body}>
            Cuando se haga la devolución, la publicación deja de mostrarse.
          </Text>
        </>
      ) : null}
      {message ? <Text style={emailText.body}>{message}</Text> : null}
      <Text style={emailText.muted}>
        {approved
          ? "Si tenés dudas, respondé este email."
          : "Si creés que es un error, respondé este email y lo revisamos."}
      </Text>
    </BaseLayout>
  );
}

WithdrawalResolvedEmail.PreviewProps = {
  siteUrl: "http://localhost:3000",
  fullName: "Ana Prueba",
  requestCode: "ARR-7K2M9P",
  decision: "approved",
} satisfies WithdrawalResolvedEmailProps;

export default WithdrawalResolvedEmail;
