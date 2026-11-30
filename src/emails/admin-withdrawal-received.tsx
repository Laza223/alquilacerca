import { Text } from "react-email";
import { BaseLayout, emailText } from "./base-layout";

export type AdminWithdrawalReceivedEmailProps = {
  siteUrl: string;
  requestCode: string;
  fullName: string;
  email: string;
  phone: string | null;
  referenceText: string;
  comment: string | null;
};

export function adminWithdrawalReceivedSubject(requestCode: string) {
  return `Pedido de arrepentimiento ${requestCode}`;
}

/**
 * Plantilla `admin_review_needed` para un pedido de arrepentimiento: admin identifica el cobro y,
 * si corresponde, devuelve la plata desde el panel de Mercado Pago.
 */
export function AdminWithdrawalReceivedEmail(props: AdminWithdrawalReceivedEmailProps) {
  return (
    <BaseLayout siteUrl={props.siteUrl} preview={`Pedido ${props.requestCode}`}>
      <Text style={emailText.heading}>Llegó un pedido de arrepentimiento</Text>
      <Text style={emailText.body}>
        Código {props.requestCode}. Identificá el cobro y decidí. La devolución se hace desde el
        panel de Mercado Pago; el sistema la detecta sola.
      </Text>
      <Text style={emailText.muted}>Nombre: {props.fullName}</Text>
      <Text style={emailText.muted}>Email: {props.email}</Text>
      {props.phone ? <Text style={emailText.muted}>Teléfono: {props.phone}</Text> : null}
      <Text style={emailText.muted}>Aviso o pago: {props.referenceText}</Text>
      {props.comment ? <Text style={emailText.muted}>Comentario: {props.comment}</Text> : null}
    </BaseLayout>
  );
}

AdminWithdrawalReceivedEmail.PreviewProps = {
  siteUrl: "http://localhost:3000",
  requestCode: "ARR-7K2M9P",
  fullName: "Ana Prueba",
  email: "ana@alquilacerca.test",
  phone: null,
  referenceText: "Aviso 1001",
  comment: null,
} satisfies AdminWithdrawalReceivedEmailProps;

export default AdminWithdrawalReceivedEmail;
