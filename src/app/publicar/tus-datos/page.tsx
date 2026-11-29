import type { Metadata } from "next";
import { headers } from "next/headers";
import { OwnerStep } from "@/components/publish/steps/owner-step";
import { getDb } from "@/db/client";
import { serverEnv } from "@/lib/env";
import { detectInAppBrowser } from "@/lib/in-app-browser";
import { getProfile, ownerProfileForm } from "@/modules/auth/profile";
import { loadStep } from "../_lib/context";

export const metadata: Metadata = { title: "Publicar: tus datos", robots: { index: false } };

export default async function OwnerPage() {
  const { listing, user } = await loadStep("owner");
  const profile = user ? await getProfile(getDb(), user.id) : null;
  const form = ownerProfileForm(profile);
  const requestHeaders = await headers();
  return (
    <OwnerStep
      listingId={listing.id}
      propertyType={listing.propertyType}
      loggedIn={Boolean(user)}
      email={user?.email ?? null}
      hasDni={form.hasDni}
      initial={{
        firstName: form.firstName,
        lastName: form.lastName,
        whatsappLocal: form.whatsappLocal,
        hideName: form.hideName,
      }}
      inAppBrowser={detectInAppBrowser(requestHeaders.get("user-agent"))}
      googleEnabled={Boolean(serverEnv().GOOGLE_CLIENT_ID)}
    />
  );
}
