import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/admin/page-header";
import { requireAdmin } from "@/modules/auth/session";

export const metadata: Metadata = { title: "Tablero" };

/** P-70 Tablero. */
export default async function AdminDashboardPage() {
  await requireAdmin("/admin");
  return <AdminPageHeader title="Tablero" />;
}
