import { Text } from "react-email";
import { BaseLayout, emailText } from "./base-layout";

export type AdminPaymentIssueEmailProps = {
  siteUrl: string;
  /** Qué pasó, en palabras. */
  summary: string;
  /** Qué tiene que hacer admin. */
  action: string;
  paymentId: string | null;
  orderId: string | null;
  listingCode: number | null;
  details: string[];
};

export function adminPaymentIssueSubject(summary: string) {
  return `Pago para revisar: ${summary}`;
}

/** Plantilla `admin_payment_issue`: un pago que no se pudo aplicar o que hay que devolver. */
export function AdminPaymentIssueEmail(props: AdminPaymentIssueEmailProps) {
  return (
    <BaseLayout siteUrl={props.siteUrl} preview={props.summary}>
      <Text style={emailText.heading}>Hay un pago para revisar</Text>
      <Text style={emailText.body}>{props.summary}</Text>
      <Text style={emailText.body}>{props.action}</Text>
      {props.paymentId ? (
        <Text style={emailText.muted}>Pago de Mercado Pago: {props.paymentId}</Text>
      ) : null}
      {props.orderId ? <Text style={emailText.muted}>Orden: {props.orderId}</Text> : null}
      {props.listingCode ? (
        <Text style={emailText.muted}>Aviso: código {props.listingCode}</Text>
      ) : null}
      {props.details.map((detail) => (
        <Text key={detail} style={emailText.muted}>
          • {detail}
        </Text>
      ))}
    </BaseLayout>
  );
}

AdminPaymentIssueEmail.PreviewProps = {
  siteUrl: "http://localhost:3000",
  summary: "El monto pagado no coincide con la orden",
  action: "El aviso no se publicó. Revisá el pago y devolvelo desde Mercado Pago.",
  paymentId: "123456789",
  orderId: "0b8f3c1e-0000-4000-8000-000000000000",
  listingCode: 1001,
  details: ["Esperado: $1.111", "Pagado: $999"],
} satisfies AdminPaymentIssueEmailProps;

export default AdminPaymentIssueEmail;
