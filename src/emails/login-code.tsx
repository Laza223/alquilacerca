import { Section, Text } from "react-email";
import { BaseLayout, EMAIL_COLORS, emailText } from "./base-layout";

export type LoginCodeEmailProps = {
  siteUrl: string;
  code: string;
  expiresInMinutes: number;
};

export function loginCodeSubject(code: string) {
  return `${code} es tu código para entrar a AlquilaCerca`;
}

/** Plantilla `login_code`: el código de 6 dígitos para iniciar sesión. */
export function LoginCodeEmail({ siteUrl, code, expiresInMinutes }: LoginCodeEmailProps) {
  return (
    <BaseLayout siteUrl={siteUrl} preview={`Tu código es ${code}`}>
      <Text style={emailText.heading}>Tu código para entrar</Text>
      <Text style={emailText.body}>Escribilo en la pantalla donde lo pediste:</Text>
      <Section
        style={{
          backgroundColor: EMAIL_COLORS.surface,
          border: `1px solid ${EMAIL_COLORS.border}`,
          borderRadius: 8,
          padding: "16px 0",
          textAlign: "center",
          margin: "0 0 16px",
        }}
      >
        <Text
          style={{
            color: EMAIL_COLORS.text,
            fontSize: 32,
            lineHeight: "40px",
            fontWeight: 700,
            letterSpacing: 8,
            fontVariantNumeric: "tabular-nums",
            margin: 0,
          }}
        >
          {code}
        </Text>
      </Section>
      <Text style={emailText.muted}>
        Vence en {expiresInMinutes} minutos. No lo compartas con nadie: AlquilaCerca nunca te lo va
        a pedir.
      </Text>
      <Text style={emailText.muted}>Si no lo pediste vos, ignorá este email.</Text>
    </BaseLayout>
  );
}

LoginCodeEmail.PreviewProps = {
  siteUrl: "http://localhost:3000",
  code: "482913",
  expiresInMinutes: 5,
} satisfies LoginCodeEmailProps;

export default LoginCodeEmail;
