import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { EmailCodeForm } from "@/components/auth/email-code-form";
import { publicEnv } from "@/lib/env";
import { getAuth } from "@/modules/auth/auth";
import { safeReturnPath } from "@/modules/auth/return-path";

export const metadata: Metadata = { title: "Código por email", robots: { index: false } };

/** P-11 Código por email: primero el email, después las seis casillas. */
export default async function EmailCodePage({
  searchParams,
}: {
  searchParams: Promise<{ volver?: string | string[] }>;
}) {
  const { volver } = await searchParams;
  const returnTo = safeReturnPath(Array.isArray(volver) ? volver[0] : volver);
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (session) redirect(returnTo);

  return (
    <section className="mx-auto flex w-full max-w-form flex-1 flex-col gap-6 px-4 py-10">
      <EmailCodeForm returnTo={returnTo} turnstileSiteKey={publicEnv.turnstileSiteKey} />
    </section>
  );
}
