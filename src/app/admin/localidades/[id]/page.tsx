import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/admin/action-button";
import { GeoImport } from "@/components/admin/geo-import";
import { GeoLocalityEditForm } from "@/components/admin/geo-locality-forms";
import { GeoNeighborhoods } from "@/components/admin/geo-neighborhoods";
import { AdminPageHeader, AdminSection, DataList } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badge";
import { getDb } from "@/db/client";
import { requireAdmin } from "@/modules/auth/session";
import { getAdminLocality } from "@/modules/geo/admin";
import {
  createNeighborhoodAction,
  importNeighborhoodsAction,
  previewNeighborhoodImportAction,
  setLocalityStatusAction,
  updateLocalityAction,
  updateNeighborhoodAction,
} from "../actions";

export const metadata: Metadata = { title: "Localidad" };

export default async function LocalityPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin(`/admin/localidades/${encodeURIComponent((await params).id)}`);
  const { id } = await params;
  const locality = await getAdminLocality(getDb(), id, new Date());
  if (!locality) notFound();
  const isActive = locality.status === "active";
  const center = locality.center;

  return (
    <div className="flex flex-col gap-8">
      <AdminPageHeader
        title={locality.name}
        back={{ href: "/admin/localidades", label: "Localidades" }}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Badge variant={isActive ? "published" : "neutral"}>
              {isActive ? "Activa" : "Inactiva"}
            </Badge>
            <span>{locality.districtName}</span>
          </span>
        }
      />

      <AdminSection title="Estado" id="estado">
        <DataList
          items={[
            { label: "Dirección", value: `/${locality.provinceSlug}/${locality.slug}` },
            { label: "Avisos visibles", value: locality.visibleListings },
            { label: "Barrios", value: locality.neighborhoodsCount },
            {
              label: "Cupo fundador",
              value: `${locality.founder.paid} usados · ${locality.founder.reserved} reservados · límite ${locality.founder.limit}`,
            },
          ]}
        />
        {!locality.hasPrices ? (
          <p role="status" className="rounded-xl bg-highlight-tint px-4 py-3 text-highlight-text">
            Esta localidad no tiene precios cargados: nadie puede publicar ahí hasta que los cargues
            en{" "}
            <Link href="/admin/precios" className="font-semibold underline">
              Precios
            </Link>
            .
          </p>
        ) : null}
        <div>
          {isActive ? (
            <ActionButton
              action={setLocalityStatusAction}
              input={{ id: locality.id, status: "inactive" as const }}
              label="Desactivar"
              variant="danger"
              danger
              confirmTitle="¿Desactivar la localidad?"
              confirmDescription={`Su página deja de verse y no se pueden empezar avisos nuevos ahí. Sus ${locality.visibleListings} avisos publicados siguen visibles hasta que venzan: ya están pagos. No se borra nada: la podés volver a activar.`}
            />
          ) : (
            <ActionButton
              action={setLocalityStatusAction}
              input={{ id: locality.id, status: "active" as const }}
              label="Activar"
              variant="primary"
              confirmTitle="¿Activar la localidad?"
              confirmDescription={
                locality.hasPrices
                  ? "Su página se publica y se puede publicar avisos ahí."
                  : "Todavía no tiene precios cargados: se publica la página, pero nadie va a poder publicar avisos hasta que los cargues."
              }
            />
          )}
        </div>
      </AdminSection>

      {center ? (
        <AdminSection title="Datos" id="datos">
          <GeoLocalityEditForm
            locality={{
              id: locality.id,
              name: locality.name,
              center,
              founder: locality.founder,
            }}
            action={updateLocalityAction}
          />
        </AdminSection>
      ) : (
        <p role="alert" className="text-danger">
          Esta localidad no tiene centro cargado.
        </p>
      )}

      {center ? (
        <AdminSection title="Barrios" id="barrios">
          <GeoNeighborhoods
            localityId={locality.id}
            localityCenter={center}
            neighborhoods={locality.neighborhoods}
            createAction={createNeighborhoodAction}
            updateAction={updateNeighborhoodAction}
          />
        </AdminSection>
      ) : null}

      <AdminSection
        title="Importar barrios"
        id="importar"
        description="Barrios propuestos desde OpenStreetMap (© colaboradores de OpenStreetMap, licencia ODbL)."
      >
        <GeoImport
          localityId={locality.id}
          localitySlug={locality.slug}
          previewAction={previewNeighborhoodImportAction}
          importAction={importNeighborhoodsAction}
        />
      </AdminSection>
    </div>
  );
}
