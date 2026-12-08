import type { Metadata } from "next";
import { GeoLocalityCreateForm } from "@/components/admin/geo-locality-forms";
import { AdminPageHeader } from "@/components/admin/page-header";
import { getDb } from "@/db/client";
import { requireAdmin } from "@/modules/auth/session";
import { listGeoOptions } from "@/modules/geo/admin";
import { createLocalityAction } from "../actions";

export const metadata: Metadata = { title: "Nueva localidad" };

export default async function NewLocalityPage() {
  await requireAdmin("/admin/localidades/nueva");
  const { districts } = await listGeoOptions(getDb());
  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader
        title="Nueva localidad"
        back={{ href: "/admin/localidades", label: "Localidades" }}
      />
      <GeoLocalityCreateForm
        districts={districts.map((district) => ({ id: district.id, name: district.name }))}
        action={createLocalityAction}
      />
    </div>
  );
}
