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
  /** Sin `kind`, es un arrepentimiento. */
  kind?: "cancellation";
};

export function adminWithdrawalReceivedSubject(requestCode: string) {
  return `Pedido de arrepentimiento ${requestCode}`;
}

export function adminCancellationReceivedSubject(requestCode: string) {
  return `Pedido de baja ${requestCode}`;
}

/**
 * Plantilla `admin_review_needed` para un pedido de arrepentimiento o de baja. En el primero,
 * admin identifica el cobro y devuelve la plata desde Mercado Pago; en la baja, confirma quién es
 * y la hace desde el panel.
 */
export function AdminWithdrawalReceivedEmail(props: AdminWithdrawalReceivedEmailProps) {
  return (
    <BaseLayout siteUrl={props.siteUrl} preview={`Pedido ${props.requestCode}`}>
      <Text style={emailText.heading}>
        {props.kind === "cancellation"
          ? "Llegó un pedido de baja"
          : "Llegó un pedido de arrepentimiento"}
      </Text>
      <Text style={emailText.body}>
        {props.kind === "cancellation"
          ? `Código ${props.requestCode}. Confirmá que es la persona dueña de la cuenta, hacé la baja y respondé el pedido: la constancia tiene que salir dentro de las 72 horas.`
          : `Código ${props.requestCode}. Identificá el cobro y decidí. La devolución se hace desde el panel de Mercado Pago; el sistema la detecta sola.`}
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
