import { Text } from "react-email";
import { BaseLayout, emailText } from "./base-layout";

export type ListingHiddenEmailProps = {
  siteUrl: string;
  title: string;
  code: number;
  targetHours: number;
  /** Por qué se ocultó: reportes de visitantes (por defecto) o revisión que abrió admin. */
  reason?: "reports" | "manual";
};

export const LISTING_HIDDEN_SUBJECT = "Pausamos tu publicación para revisarla";

/** Plantilla `listing_hidden`: el aviso quedó oculto por reportes o porque admin lo mandó a revisar. */
export function ListingHiddenEmail({
  siteUrl,
  title,
  code,
  targetHours,
  reason = "reports",
}: ListingHiddenEmailProps) {
  return (
    <BaseLayout siteUrl={siteUrl} preview="Lo vamos a revisar y te escribimos">
      <Text style={emailText.heading}>Pausamos tu publicación para revisarla</Text>
      <Text style={emailText.body}>
        {reason === "manual"
          ? `Tu publicación «${title}» (número ${code}) dejó de mostrarse mientras la revisamos.`
          : `Tu publicación «${title}» (número ${code}) recibió varios reportes de personas que la vieron, así que dejó de mostrarse mientras la revisamos.`}
      </Text>
      <Text style={emailText.body}>
        Te escribimos por acá cuando esté revisada, en general dentro de las {targetHours} horas. Si
        todo está bien, vuelve a publicarse y recupera el tiempo que estuvo oculto.
      </Text>
      <Text style={emailText.muted}>
        Si tenés dudas o querés contarnos algo, respondé este email.
      </Text>
    </BaseLayout>
  );
}

ListingHiddenEmail.PreviewProps = {
  siteUrl: "http://localhost:3000",
  title: "Depto 2 ambientes en Centro",
  code: 1001,
  targetHours: 24,
} satisfies ListingHiddenEmailProps;

export default ListingHiddenEmail;
