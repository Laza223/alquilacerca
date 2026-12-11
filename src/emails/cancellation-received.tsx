import { Text } from "react-email";
import { BaseLayout, emailText } from "./base-layout";

export type CancellationReceivedEmailProps = {
  siteUrl: string;
  fullName: string;
  requestCode: string;
  /** Qué pidió dar de baja. */
  referenceText: string;
};

export function cancellationReceivedSubject(requestCode: string) {
  return `Recibimos tu pedido de baja (${requestCode})`;
}

/** Plantilla `cancellation_received`: constancia del pedido de baja, con su código. */
export function CancellationReceivedEmail({
  siteUrl,
  fullName,
  requestCode,
  referenceText,
}: CancellationReceivedEmailProps) {
  return (
    <BaseLayout siteUrl={siteUrl} preview={`Código del pedido: ${requestCode}`}>
      <Text style={emailText.heading}>Recibimos tu pedido de baja</Text>
      <Text style={emailText.body}>
        Hola, {fullName}. Recibimos este pedido: {referenceText}.
      </Text>
      <Text style={emailText.body}>El código de tu pedido es {requestCode}. Guardalo.</Text>
      <Text style={emailText.body}>
        Antes de dar de baja algo confirmamos que sos vos. Si hace falta, te escribimos a este
        email.
      </Text>
      <Text style={emailText.muted}>
        Si no pediste nada, respondé este email: no se da de baja nada sin confirmarlo.
      </Text>
    </BaseLayout>
  );
}

CancellationReceivedEmail.PreviewProps = {
  siteUrl: "http://localhost:3000",
  fullName: "Ana Prueba",
  requestCode: "BAJA-7K2M9P",
  referenceText: "Baja de la propiedad 1001",
} satisfies CancellationReceivedEmailProps;

export default CancellationReceivedEmail;
