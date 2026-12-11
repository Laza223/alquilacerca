import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type * as React from "react";
import { AdminNav } from "@/components/admin/admin-nav";
import { isActiveAdmin } from "@/modules/auth/guards";
import { adminEmailSet, getCurrentUser } from "@/modules/auth/session";

export const metadata: Metadata = {
  title: { default: "Administración", template: "%s · Admin · AlquilaCerca" },
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/**
 * Panel de admin (P-70 a P-79). Este layout solo evita dibujar la navegación a quien no es admin:
 * un layout no se vuelve a ejecutar al navegar, así que la comprobación que protege está en cada
 * página (`requireAdmin`), ruta y acción (`runAdminAction`). Sin sesión, la página manda a
 * ingresar y vuelve a la misma dirección.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (user && !isActiveAdmin(user, adminEmailSet())) notFound();
  return (
    <div className="mx-auto flex w-full max-w-content flex-1 flex-col gap-6 px-4 py-6">
      {user ? <AdminNav /> : null}
      {children}
    </div>
  );
}
