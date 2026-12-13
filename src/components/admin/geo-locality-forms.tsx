"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { SelectField, TextField } from "@/components/publish/form-controls";
import { Button } from "@/components/ui/button";
import type { GeoPoint } from "@/db/schema/types";
import type { ActionResult } from "@/modules/auth/guards";
import type { CreateLocalityInput, UpdateLocalityInput } from "@/modules/geo/admin";
import { GeoPointPicker } from "./geo-point-picker";
import { useAdminAction } from "./use-admin-action";

/** Desde dónde arranca el mapa de una localidad nueva (el Corredor Oeste). */
const DEFAULT_CENTER: GeoPoint = { lat: -34.6, lng: -59.1 };
const NEW_DISTRICT = "__new";

function parseQuota(raw: string): number | null {
  const trimmed = raw.trim();
  return /^\d{1,5}$/.test(trimmed) ? Number(trimmed) : null;
}

/** Alta de una localidad. Nace inactiva: se activa desde su pantalla cuando está lista. */
export function GeoLocalityCreateForm({
  districts,
  action,
}: {
  districts: { id: string; name: string }[];
  action: (input: CreateLocalityInput) => Promise<ActionResult<{ id: string; slug: string }>>;
}) {
  const router = useRouter();
  const { state, run } = useAdminAction();
  const [name, setName] = useState("");
  const [districtId, setDistrictId] = useState("");
  const [districtName, setDistrictName] = useState("");
  const [quota, setQuota] = useState("");
  const [center, setCenter] = useState<GeoPoint>(DEFAULT_CENTER);
  const [mapUnavailable, setMapUnavailable] = useState(false);
  const [localError, setLocalError] = useState<Record<string, string>>({});
  const isNewDistrict = districtId === NEW_DISTRICT;
  const errors = { ...state.fieldErrors, ...localError };

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const founderQuotaLimit = parseQuota(quota);
    const problems: Record<string, string> = {};
    if (name.trim().length < 2) problems.name = "Escribí el nombre de la localidad.";
    if (founderQuotaLimit === null) problems.founderQuotaLimit = "Escribí el cupo como un número.";
    if (!districtId) problems.district = "Elegí un partido o creá uno nuevo.";
    if (isNewDistrict && districtName.trim().length < 2) {
      problems["district.name"] = "Escribí el nombre del partido.";
    }
    setLocalError(problems);
    if (Object.keys(problems).length > 0 || founderQuotaLimit === null) return;
    const result = await run(
      () =>
        action({
          name,
          center,
          founderQuotaLimit,
          district: isNewDistrict
            ? { kind: "new", name: districtName }
            : { kind: "existing", id: districtId },
        }),
      { refresh: false },
    );
    if (result?.ok) router.push(`/admin/localidades/${result.data.id}`);
  }

  return (
    <form onSubmit={submit} className="flex max-w-form flex-col gap-5" noValidate>
      <TextField
        label="Nombre"
        value={name}
        onChange={setName}
        error={errors.name}
        maxLength={80}
      />
      <SelectField
        label="Partido"
        value={districtId}
        onChange={setDistrictId}
        placeholder="Elegí un partido"
        error={errors.district}
        options={[
          ...districts.map((district) => ({ value: district.id, label: district.name })),
          { value: NEW_DISTRICT, label: "Otro partido (crear uno nuevo)" },
        ]}
      />
      {isNewDistrict ? (
        <TextField
          label="Nombre del partido nuevo"
          value={districtName}
          onChange={setDistrictName}
          error={errors["district.name"]}
          maxLength={80}
        />
      ) : null}
      <TextField
        label="Cupo fundador"
        value={quota}
        onChange={setQuota}
        inputMode="numeric"
        hint="Cuántos avisos pueden publicarse a precio fundador en esta localidad."
        error={errors.founderQuotaLimit}
      />
      <GeoPointPicker
        label="Centro de la localidad"
        value={center}
        onChange={setCenter}
        onUnavailable={() => setMapUnavailable(true)}
      />
      {state.status === "error" ? (
        <p role="alert" className="type-small text-danger">
          {state.message}
        </p>
      ) : null}
      <Button
        type="submit"
        size="lg"
        disabled={state.status === "pending" || mapUnavailable}
        className="w-full sm:w-auto"
      >
        {state.status === "pending" ? "Creando…" : "Crear localidad"}
      </Button>
      <p className="type-small text-text-muted">
        Queda inactiva. Después cargá sus barrios y sus precios, y activala.
      </p>
    </form>
  );
}

/** Nombre, centro y cupo fundador de una localidad, con lo usado y reservado a la vista. */
export function GeoLocalityEditForm({
  locality,
  action,
}: {
  locality: {
    id: string;
    name: string;
    center: GeoPoint;
    founder: { limit: number; paid: number; reserved: number };
  };
  action: (input: UpdateLocalityInput) => Promise<ActionResult<{ changed: boolean }>>;
}) {
  const { state, run } = useAdminAction();
  const [name, setName] = useState(locality.name);
  const [quota, setQuota] = useState(String(locality.founder.limit));
  const [center, setCenter] = useState(locality.center);
  const [localError, setLocalError] = useState<Record<string, string>>({});
  const inUse = locality.founder.paid + locality.founder.reserved;
  const errors = { ...state.fieldErrors, ...localError };

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const founderQuotaLimit = parseQuota(quota);
    if (founderQuotaLimit === null) {
      setLocalError({ founderQuotaLimit: "Escribí el cupo como un número." });
      return;
    }
    setLocalError({});
    await run(() => action({ id: locality.id, name, center, founderQuotaLimit }), {
      successMessage: "Guardado.",
    });
  }

  return (
    <form onSubmit={submit} className="flex max-w-form flex-col gap-5" noValidate>
      <TextField
        label="Nombre"
        value={name}
        onChange={setName}
        error={errors.name}
        maxLength={80}
      />
      <p className="type-small text-text-muted">
        La dirección del sitio no cambia aunque cambies el nombre.
      </p>
      <TextField
        label="Cupo fundador"
        value={quota}
        onChange={setQuota}
        inputMode="numeric"
        hint={`Hay ${locality.founder.paid} usados y ${locality.founder.reserved} reservados: el cupo no puede ser menor a ${inUse}.`}
        error={errors.founderQuotaLimit}
      />
      <GeoPointPicker label="Centro de la localidad" value={center} onChange={setCenter} />
      {state.status === "error" ? (
        <p role="alert" className="type-small text-danger">
          {state.message}
        </p>
      ) : null}
      {state.status === "done" ? (
        <p role="status" className="type-small text-primary">
          {state.message}
        </p>
      ) : null}
      <Button
        type="submit"
        size="lg"
        disabled={state.status === "pending"}
        className="w-full sm:w-auto"
      >
        {state.status === "pending" ? "Guardando…" : "Guardar cambios"}
      </Button>
    </form>
  );
}
