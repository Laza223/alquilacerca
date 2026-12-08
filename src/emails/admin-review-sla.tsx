import { Text } from "react-email";
import { BaseLayout, EmailButton, emailText } from "./base-layout";

export type AdminReviewSlaEmailProps = {
  siteUrl: string;
  targetHours: number;
  cases: { code: number; title: string; hours: number; origin: string }[];
  /** Total de casos demorados (la lista muestra los primeros). */
  overdue: number;
  pendingWithdrawals: number;
  openPaymentIssues: number;
};

export function adminReviewSlaSubject(overdue: number) {
  return overdue === 1
    ? "Hay 1 aviso esperando revisión hace mucho"
    : `Hay ${overdue} avisos esperando revisión hace mucho`;
}

/**
 * Aviso de demora (tarea `review-sla`): casos que llevan en la cola más que el plazo que se le
 * promete al dueño (`review_target_hours`). Sale con la plantilla `admin_review_needed`.
 */
export function AdminReviewSlaEmail({
  siteUrl,
  targetHours,
  cases,
  overdue,
  pendingWithdrawals,
  openPaymentIssues,
}: AdminReviewSlaEmailProps) {
  return (
    <BaseLayout siteUrl={siteUrl} preview={`Más de ${targetHours} horas en la cola`}>
      <Text style={emailText.heading}>Casos demorados en la cola de revisión</Text>
      <Text style={emailText.body}>
        Estos avisos llevan más de {targetHours} horas esperando, el plazo que les decimos a los
        dueños:
      </Text>
      {cases.map((item) => (
        <Text key={item.code} style={emailText.muted}>
          • Código {item.code}: «{item.title}» ({item.origin}, hace {item.hours} horas)
        </Text>
      ))}
      {overdue > cases.length ? (
        <Text style={emailText.muted}>…y {overdue - cases.length} más.</Text>
      ) : null}
      {pendingWithdrawals > 0 || openPaymentIssues > 0 ? (
        <Text style={emailText.body}>
          Además: {pendingWithdrawals} pedidos de arrepentimiento sin resolver y {openPaymentIssues}{" "}
          pagos con problemas.
        </Text>
      ) : null}
      <EmailButton href={`${siteUrl.replace(/\/$/, "")}/admin/revision`}>Ir a la cola</EmailButton>
    </BaseLayout>
  );
}

AdminReviewSlaEmail.PreviewProps = {
  siteUrl: "http://localhost:3000",
  targetHours: 24,
  cases: [
    { code: 1001, title: "Depto 2 ambientes en Centro", hours: 30, origin: "Antes de pagar" },
  ],
  overdue: 1,
  pendingWithdrawals: 0,
  openPaymentIssues: 0,
} satisfies AdminReviewSlaEmailProps;

export default AdminReviewSlaEmail;
