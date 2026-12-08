import { Text } from "react-email";
import { BaseLayout, emailText } from "./base-layout";

export type AdminReviewNeededEmailProps = {
  siteUrl: string;
  title: string;
  code: number;
  locality: string;
  reasons: string[];
  /**
   * Antes de pagar (por defecto), oculto por reportes con el aviso ya publicado, o editado por el
   * dueño con un cambio que pide revisión. `broker_contact`: el dueño avisa que lo contactó una
   * inmobiliaria (el aviso sigue publicado; hay que mirar sus contactos).
   */
  origin?: "pre_payment" | "reports" | "edit" | "broker_contact";
};

export function adminReviewNeededSubject(code: number) {
  return `Aviso para revisar: código ${code}`;
}

/** Plantilla `admin_review_needed`: caso nuevo en la cola de revisión. */
export function AdminReviewNeededEmail({
  siteUrl,
  title,
  code,
  locality,
  reasons,
  origin = "pre_payment",
}: AdminReviewNeededEmailProps) {
  return (
    <BaseLayout siteUrl={siteUrl} preview={`Código ${code}: ${reasons.join(", ")}`}>
      <Text style={emailText.heading}>Hay un aviso para revisar</Text>
      <Text style={emailText.body}>
        «{title}», código {code}, en {locality}.{" "}
        {origin === "reports"
          ? "Estaba publicado y quedó oculto por reportes."
          : origin === "edit"
            ? "Estaba publicado y el dueño lo editó: quedó oculto hasta que se revise."
            : origin === "broker_contact"
              ? "El dueño avisa que lo contactó una inmobiliaria. El aviso sigue publicado: mirá sus contactos recientes en el registro."
              : "Todavía no pagó."}
      </Text>
      <Text style={emailText.body}>Por qué llegó a revisión:</Text>
      {reasons.map((reason) => (
        <Text key={reason} style={emailText.muted}>
          • {reason}
        </Text>
      ))}
    </BaseLayout>
  );
}

AdminReviewNeededEmail.PreviewProps = {
  siteUrl: "http://localhost:3000",
  title: "Depto 2 ambientes en Centro",
  code: 1001,
  locality: "Luján",
  reasons: ["Palabras de inmobiliaria en el texto"],
} satisfies AdminReviewNeededEmailProps;

export default AdminReviewNeededEmail;
