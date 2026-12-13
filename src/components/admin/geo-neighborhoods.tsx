"use client";

import { useState } from "react";
import { CheckboxRow, TextField } from "@/components/publish/form-controls";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { GeoPoint } from "@/db/schema/types";
import type { ActionResult } from "@/modules/auth/guards";
import type { CreateNeighborhoodInput, UpdateNeighborhoodInput } from "@/modules/geo/admin";
import { ConfirmDialog, withDraftReset } from "./confirm-dialog";
import { GeoPointPicker } from "./geo-point-picker";
import { AdminTable, Td, Th, Tr } from "./table";
import { useAdminAction } from "./use-admin-action";

export type NeighborhoodRow = {
  id: string;
  name: string;
  slug: string;
  center: GeoPoint | null;
  isActive: boolean;
};

type CreateAction = (input: CreateNeighborhoodInput) => Promise<ActionResult<{ id: string }>>;
type UpdateAction = (input: UpdateNeighborhoodInput) => Promise<ActionResult<{ changed: boolean }>>;

/** Alta de un barrio: nombre y centro en el mapa. La dirección sale del nombre. */
function AddNeighborhoodForm({
  localityId,
  localityCenter,
  action,
}: {
  localityId: string;
  localityCenter: GeoPoint;
  action: CreateAction;
}) {
  const { state, run, reset } = useAdminAction();
  const [name, setName] = useState("");
  const [center, setCenter] = useState(localityCenter);
  const [mapUnavailable, setMapUnavailable] = useState(false);
  return (
    <ConfirmDialog
      trigger={
        <Button variant="secondary" size="md" onClick={reset}>
          Agregar barrio
        </Button>
      }
      title="Agregar barrio"
      description="Ubicá el centro en el mapa. El nombre no puede ser un tipo de propiedad (casas, departamentos, PH…)."
      confirmLabel="Agregar"
      pending={state.status === "pending"}
      error={state.status === "error" ? (state.fieldErrors?.name ?? state.message) : undefined}
      confirmDisabled={name.trim().length < 2 || mapUnavailable}
      onConfirm={async () => {
        const result = await run(() => action({ localityId, name, center }));
        if (result?.ok) {
          setName("");
          setCenter(localityCenter);
        }
        return Boolean(result?.ok);
      }}
    >
      <TextField label="Nombre" value={name} onChange={setName} maxLength={80} />
      <GeoPointPicker
        label="Centro del barrio"
        value={center}
        onChange={setCenter}
        zoom={14}
        onUnavailable={() => setMapUnavailable(true)}
      />
    </ConfirmDialog>
  );
}

function EditNeighborhoodForm({
  neighborhood,
  localityCenter,
  action,
}: {
  neighborhood: NeighborhoodRow;
  localityCenter: GeoPoint;
  action: UpdateAction;
}) {
  const { state, run, reset } = useAdminAction();
  const [name, setName] = useState(neighborhood.name);
  const [isActive, setIsActive] = useState(neighborhood.isActive);
  const [center, setCenter] = useState(neighborhood.center ?? localityCenter);
  const [mapUnavailable, setMapUnavailable] = useState(false);
  return (
    <ConfirmDialog
      trigger={
        <Button variant="text" size="md" onClick={reset}>
          Editar
        </Button>
      }
      title={`Editar ${neighborhood.name}`}
      description={`La dirección (${neighborhood.slug}) no cambia aunque cambies el nombre.`}
      confirmLabel="Guardar"
      pending={state.status === "pending"}
      error={state.status === "error" ? (state.fieldErrors?.name ?? state.message) : undefined}
      confirmDisabled={name.trim().length < 2 || (mapUnavailable && !neighborhood.center)}
      onConfirm={async () => {
        const result = await run(() => action({ id: neighborhood.id, name, center, isActive }));
        return Boolean(result?.ok);
      }}
    >
      <TextField label="Nombre" value={name} onChange={setName} maxLength={80} />
      <CheckboxRow
        label="Activo"
        hint="Un barrio inactivo no aparece en el buscador, en los filtros ni al publicar."
        checked={isActive}
        onChange={setIsActive}
      />
      <GeoPointPicker
        label="Centro del barrio"
        value={center}
        onChange={setCenter}
        zoom={14}
        onUnavailable={() => setMapUnavailable(true)}
      />
    </ConfirmDialog>
  );
}

export function GeoNeighborhoods({
  localityId,
  localityCenter,
  neighborhoods,
  createAction,
  updateAction,
}: {
  localityId: string;
  localityCenter: GeoPoint;
  neighborhoods: NeighborhoodRow[];
  createAction: CreateAction;
  updateAction: UpdateAction;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div>
        <AddNeighborhood
          localityId={localityId}
          localityCenter={localityCenter}
          action={createAction}
        />
      </div>
      {neighborhoods.length === 0 ? (
        <p className="type-small text-text-muted">Todavía no tiene barrios.</p>
      ) : (
        <AdminTable caption="Barrios de la localidad">
          <thead>
            <tr>
              <Th>Barrio</Th>
              <Th>Dirección</Th>
              <Th>Estado</Th>
              <Th>
                <span className="sr-only">Acciones</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {neighborhoods.map((neighborhood) => (
              <Tr key={neighborhood.id}>
                <Td className="font-medium">{neighborhood.name}</Td>
                <Td className="text-text-muted">{neighborhood.slug}</Td>
                <Td>
                  <Badge variant={neighborhood.isActive ? "published" : "neutral"}>
                    {neighborhood.isActive ? "Activo" : "Inactivo"}
                  </Badge>
                </Td>
                <Td>
                  <EditNeighborhood
                    neighborhood={neighborhood}
                    localityCenter={localityCenter}
                    action={updateAction}
                  />
                </Td>
              </Tr>
            ))}
          </tbody>
        </AdminTable>
      )}
    </div>
  );
}

const AddNeighborhood = withDraftReset(AddNeighborhoodForm);
const EditNeighborhood = withDraftReset(EditNeighborhoodForm);
