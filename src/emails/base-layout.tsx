import type * as React from "react";
import { Body, Button, Container, Head, Hr, Html, Img, Preview, Section, Text } from "react-email";

/**
 * Plantilla base de todos los emails: logo, contenido y pie.
 * Los colores salen de DESIGN.md. El logo va en PNG porque los programas de correo
 * no muestran SVG.
 */
export const EMAIL_COLORS = {
  bg: "#FFFFFF",
  surface: "#F8FAFC",
  border: "#E2E8F0",
  text: "#0F172A",
  muted: "#475569",
  primary: "#0F766E",
} as const;

const fontFamily =
  "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export function BaseLayout({
  siteUrl,
  preview,
  children,
}: {
  siteUrl: string;
  preview: string;
  children: React.ReactNode;
}) {
  return (
    <Html lang="es">
      <Head />
      <Preview>{preview}</Preview>
      <Body
        style={{ backgroundColor: EMAIL_COLORS.surface, margin: 0, padding: "24px 0", fontFamily }}
      >
        <Container
          style={{
            backgroundColor: EMAIL_COLORS.bg,
            border: `1px solid ${EMAIL_COLORS.border}`,
            borderRadius: 12,
            maxWidth: 480,
            margin: "0 auto",
            padding: "32px 24px",
          }}
        >
          <Section style={{ textAlign: "center", paddingBottom: 24 }}>
            <Img
              src={`${siteUrl}/brand/logo-email.png`}
              alt="AlquilaCerca"
              width={174}
              height={96}
              style={{ margin: "0 auto" }}
            />
          </Section>
          {children}
          <Hr style={{ borderColor: EMAIL_COLORS.border, margin: "32px 0 16px" }} />
          <Text style={{ color: EMAIL_COLORS.muted, fontSize: 12, lineHeight: "18px", margin: 0 }}>
            AlquilaCerca nunca te va a pedir códigos, contraseñas ni datos de tarjeta por email,
            WhatsApp ni teléfono.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

export const emailText = {
  heading: {
    color: EMAIL_COLORS.text,
    fontSize: 20,
    lineHeight: "26px",
    fontWeight: 700,
    margin: "0 0 12px",
  },
  body: { color: EMAIL_COLORS.text, fontSize: 16, lineHeight: "24px", margin: "0 0 16px" },
  muted: { color: EMAIL_COLORS.muted, fontSize: 14, lineHeight: "20px", margin: "0 0 12px" },
} as const;

/** Botón principal de un email: petróleo, texto blanco, 48 de alto (DESIGN.md). */
export function EmailButton({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Section style={{ textAlign: "center", margin: "8px 0 24px" }}>
      <Button
        href={href}
        style={{
          backgroundColor: EMAIL_COLORS.primary,
          borderRadius: 8,
          color: "#FFFFFF",
          display: "inline-block",
          fontSize: 16,
          fontWeight: 600,
          lineHeight: "48px",
          padding: "0 24px",
          textDecoration: "none",
        }}
      >
        {children}
      </Button>
    </Section>
  );
}
