import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { LoginOptions } from "@/components/auth/login-options";
import { Logo } from "@/components/brand/logo";
import { serverEnv } from "@/lib/env";
import { detectInAppBrowser } from "@/lib/in-app-browser";
import { getAuth } from "@/modules/auth/auth";
import { safeReturnPath } from "@/modules/auth/return-path";

export const metadata: Metadata = { title: "Ingresar", robots: { index: false } };

/** P-10 Ingresar: Google y código por email. Dentro de Facebook o Instagram, el código va primero. */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ volver?: string | string[] }>;
}) {
  const { volver } = await searchParams;
  const returnTo = safeReturnPath(Array.isArray(volver) ? volver[0] : volver);
  const requestHeaders = await headers();

  const session = await getAuth().api.getSession({ headers: requestHeaders });
  if (session) redirect(returnTo);

  const inAppBrowser = detectInAppBrowser(requestHeaders.get("user-agent"));
  const env = serverEnv();
  // Quien vuelve a mitad de una publicación tiene que saber que no perdió nada.
  const publishing = returnTo === "/publicar/continuar";

  return (
    <section className="mx-auto flex w-full max-w-form flex-1 flex-col items-center gap-6 px-4 py-10">
      <Logo variant="mark" size="sm" />
      <div className="flex w-full flex-col gap-2 text-center">
        <h1 className="type-h1 text-text">
          {publishing
            ? "Entrá para seguir con tu publicación"
            : "Entrá para hablar con dueños o publicar"}
        </h1>
        <p className="type-body text-text-muted">
          {publishing
            ? "Lo que cargaste está guardado. Es gratis y no necesitás crear contraseña."
            : "Es gratis y no necesitás crear contraseña. Cuidamos que no entren inmobiliarias ni spam."}
        </p>
      </div>
      <LoginOptions
        returnTo={returnTo}
        inAppBrowser={inAppBrowser}
        googleEnabled={Boolean(env.GOOGLE_CLIENT_ID)}
      />
    </section>
  );
}
