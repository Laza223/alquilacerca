import { Text } from "react-email";
import { BaseLayout, emailText } from "./base-layout";

export type WithdrawalReceivedEmailProps = {
  siteUrl: string;
  fullName: string;
  /** Código del pedido, el mismo que se mostró en pantalla. */
  requestCode: string;
};

export function withdrawalReceivedSubject(requestCode: string) {
  return `Recibimos tu pedido de arrepentimiento (${requestCode})`;
}

/** Plantilla `withdrawal_received`: confirmación del pedido de arrepentimiento. */
export function WithdrawalReceivedEmail({
  siteUrl,
  fullName,
  requestCode,
}: WithdrawalReceivedEmailProps) {
  return (
    <BaseLayout siteUrl={siteUrl} preview={`Código del pedido: ${requestCode}`}>
      <Text style={emailText.heading}>Recibimos tu pedido</Text>
      <Text style={emailText.body}>Hola, {fullName}. Recibimos tu pedido de arrepentimiento.</Text>
      <Text style={emailText.body}>
        El código de tu pedido es {requestCode}. Guardalo: te lo vamos a pedir si nos escribís por
        este tema.
      </Text>
      <Text style={emailText.body}>
        Vamos a identificar tu pago y te escribimos por acá con la respuesta.
      </Text>
      <Text style={emailText.muted}>Si tenés dudas, respondé este email.</Text>
    </BaseLayout>
  );
}

WithdrawalReceivedEmail.PreviewProps = {
  siteUrl: "http://localhost:3000",
  fullName: "Ana Prueba",
  requestCode: "ARR-7K2M9P",
} satisfies WithdrawalReceivedEmailProps;

export default WithdrawalReceivedEmail;
