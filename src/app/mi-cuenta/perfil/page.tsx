import type { Metadata } from "next";
import { BackToAccount } from "@/components/account/back-link";
import { ProfileForm } from "@/components/account/profile-form";
import { getDb } from "@/db/client";
import { getProfile } from "@/modules/auth/profile";
import { requireUser } from "@/modules/auth/session";

export const metadata: Metadata = { title: "Perfil" };

/** P-43: nombre, apellido, email, WhatsApp, "Ocultar mi nombre" y cerrar sesión. */
export default async function ProfilePage() {
  const user = await requireUser("/mi-cuenta/perfil");
  const profile = await getProfile(getDb(), user.id);
  return (
    <>
      <BackToAccount />
      <h1 className="type-h1 text-text">Perfil</h1>
      <ProfileForm
        email={user.email}
        hasDni={Boolean(profile?.dniHash)}
        initial={{
          firstName: profile?.firstName ?? "",
          lastName: profile?.lastName ?? "",
          whatsapp: profile?.whatsappE164?.replace(/^\+549/, "") ?? "",
          hideName: profile?.hideName ?? false,
        }}
      />
    </>
  );
}
