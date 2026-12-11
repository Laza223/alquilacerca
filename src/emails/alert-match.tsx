import { Link, Section, Text } from "react-email";
import { BaseLayout, EMAIL_COLORS, EmailButton, emailText } from "./base-layout";

export type AlertMatchListing = {
  title: string;
  price: string;
  details: string;
  zone: string;
  url: string;
};

export type AlertMatchEmailProps = {
  siteUrl: string;
  description: string[];
  listings: AlertMatchListing[];
  total: number;
  listUrl: string;
  unsubscribeUrl: string;
};

export function alertMatchSubject(total: number, zone: string) {
  return total === 1
    ? `Hay una propiedad nueva en ${zone}`
    : `Hay ${total} propiedades nuevas en ${zone}`;
}

/** Plantilla `alert_match`: avisos nuevos que coinciden con una búsqueda guardada. */
export function AlertMatchEmail({
  siteUrl,
  description,
  listings,
  total,
  listUrl,
  unsubscribeUrl,
}: AlertMatchEmailProps) {
  const extra = total - listings.length;
  return (
    <BaseLayout siteUrl={siteUrl} preview={description.join(" · ")}>
      <Text style={emailText.heading}>
        {total === 1
          ? "Entró una propiedad que te puede interesar"
          : `Entraron ${total} propiedades nuevas`}
      </Text>
      <Text style={emailText.muted}>Tu alerta: {description.join(" · ")}</Text>
      {listings.map((listing) => (
        <Section
          key={listing.url}
          style={{
            border: `1px solid ${EMAIL_COLORS.border}`,
            borderRadius: 12,
            padding: "12px 16px",
            margin: "0 0 12px",
          }}
        >
          <Text style={{ ...emailText.body, fontWeight: 700, margin: "0 0 4px" }}>
            {listing.price}
          </Text>
          <Text style={{ ...emailText.body, margin: "0 0 4px" }}>
            <Link href={listing.url} style={{ color: EMAIL_COLORS.primary }}>
              {listing.title}
            </Link>
          </Text>
          <Text style={{ ...emailText.muted, margin: 0 }}>
            {listing.details} · {listing.zone}
          </Text>
        </Section>
      ))}
      {extra > 0 ? (
        <Text style={emailText.muted}>
          {extra === 1 ? "Y 1 propiedad más." : `Y ${extra} propiedades más.`}
        </Text>
      ) : null}
      <EmailButton href={listUrl}>Ver las propiedades</EmailButton>
      <Text style={emailText.muted}>
        Recibís este email porque creaste esta alerta en AlquilaCerca.{" "}
        <Link href={unsubscribeUrl} style={{ color: EMAIL_COLORS.muted }}>
          Darme de baja de esta alerta
        </Link>
        .
      </Text>
    </BaseLayout>
  );
}

AlertMatchEmail.PreviewProps = {
  siteUrl: "http://localhost:3000",
  description: ["Departamentos en Luján", "hasta $500.000"],
  listings: [
    {
      title: "Depto 2 ambientes luminoso",
      price: "$450.000",
      details: "Departamento · 2 ambientes",
      zone: "Centro, Luján",
      url: "http://localhost:3000/propiedad/departamento-2-ambientes-lujan-centro-1001",
    },
  ],
  total: 1,
  listUrl: "http://localhost:3000/buenos-aires/lujan/departamentos",
  unsubscribeUrl: "http://localhost:3000/a/ejemplo",
} satisfies AlertMatchEmailProps;

export default AlertMatchEmail;
