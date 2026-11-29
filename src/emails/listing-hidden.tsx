import { Text } from "react-email";
import { BaseLayout, emailText } from "./base-layout";

export type ListingHiddenEmailProps = {
  siteUrl: string;
  title: string;
  code: number;
  targetHours: number;
};

export const LISTING_HIDDEN_SUBJECT = "Pausamos tu aviso para revisarlo";

/** Plantilla `listing_hidden`: el aviso quedó oculto porque superó el umbral de reportes. */
export function ListingHiddenEmail({ siteUrl, title, code, targetHours }: ListingHiddenEmailProps) {
  return (
    <BaseLayout siteUrl={siteUrl} preview="Lo vamos a revisar y te escribimos">
      <Text style={emailText.heading}>Pausamos tu aviso para revisarlo</Text>
      <Text style={emailText.body}>
        Tu aviso «{title}» (código {code}) recibió varios reportes de personas que lo vieron, así
        que dejó de mostrarse mientras lo revisamos.
      </Text>
      <Text style={emailText.body}>
        Te escribimos por acá cuando esté revisado, en general dentro de las {targetHours} horas. Si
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
