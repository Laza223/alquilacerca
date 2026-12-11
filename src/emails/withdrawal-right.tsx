import { Link, Text } from "react-email";
import { emailText } from "./base-layout";

/** El derecho de arrepentimiento, en cada email que confirma una compra (Ley 24.240, art. 34). */
export function WithdrawalRight({ siteUrl }: { siteUrl: string }) {
  return (
    <Text style={emailText.muted}>
      Tenés 10 días corridos para arrepentirte, sin dar motivos y sin costo, con el{" "}
      <Link href={`${siteUrl}/arrepentimiento`}>Botón de arrepentimiento</Link>. Guardá este email:
      las condiciones de tu compra están en los{" "}
      <Link href={`${siteUrl}/terminos`}>términos y condiciones</Link>.
    </Text>
  );
}
