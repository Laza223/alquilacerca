import { Bell } from "lucide-react";
import type { Metadata } from "next";
import { AlertRow } from "@/components/account/alert-row";
import { BackToAccount } from "@/components/account/back-link";
import { AlertButton } from "@/components/listing/alert-sheet";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { getDb } from "@/db/client";
import { listSavedSearches } from "@/modules/alerts/saved-searches";
import { requireUser } from "@/modules/auth/session";
import { catalogZones } from "@/modules/geo/cached";

export const metadata: Metadata = { title: "Alertas" };

/** P-42: búsquedas guardadas con su frecuencia, para pausarlas, borrarlas o crear otra. */
export default async function AlertsPage() {
  const user = await requireUser("/mi-cuenta/alertas");
  const [alerts, zones] = await Promise.all([
    listSavedSearches(getDb(), user.id),
    catalogZones.filterZones(),
  ]);
  const localities = zones.map((zone) => ({
    provinceSlug: zone.provinceSlug,
    slug: zone.slug,
    name: zone.name,
  }));
  const create = (
    <AlertButton
      criteria={null}
      localities={localities}
      label="Crear una alerta"
      variant={alerts.length ? "secondary" : "primary"}
    />
  );

  return (
    <>
      <BackToAccount />
      <header className="flex flex-col gap-1">
        <h1 className="type-h1 text-text">Alertas</h1>
        <p className="type-body text-text-muted">
          Te mandamos un email cuando entra una propiedad que coincide. También podés crear una
          desde cualquier listado, con los filtros puestos.
        </p>
      </header>
      {alerts.length === 0 ? (
        <Empty className="border border-border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Bell className="text-primary" />
            </EmptyMedia>
            <EmptyTitle className="type-h3">Todavía no tenés alertas</EmptyTitle>
            <EmptyDescription className="type-body text-text-muted">
              Elegí una zona y te avisamos cuando aparezca algo nuevo.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>{create}</EmptyContent>
        </Empty>
      ) : (
        <>
          <ul className="flex flex-col gap-3">
            {alerts.map((alert) => (
              <li key={alert.id}>
                <AlertRow
                  alert={{
                    id: alert.id,
                    isActive: alert.isActive,
                    frequency: alert.frequency,
                    description: alert.description,
                    url: alert.url,
                  }}
                />
              </li>
            ))}
          </ul>
          <div>{create}</div>
        </>
      )}
    </>
  );
}
