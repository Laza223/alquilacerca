"use client";

import { useState } from "react";
import { CheckboxRow, MoneyField, SelectField } from "@/components/publish/form-controls";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/money";
import type { ActionResult } from "@/modules/auth/guards";
import type { PriceCell, PricingTable } from "@/modules/payments/prices-admin";
import { ConfirmDialog, withDraftReset } from "./confirm-dialog";
import { AdminEmpty, AdminSection } from "./page-header";
import { AdminTable, Td, Th, Tr } from "./table";
import { useAdminAction } from "./use-admin-action";

type Plan = PricingTable["plans"][number];
type Pack = PricingTable["packs"][number];
type Action<I> = (input: I) => Promise<ActionResult<null>>;

export type PricesActions = {
  setPrice: Action<{
    planId: string;
    localityId: string | null;
    listPrice: number;
    founderPrice: number;
  }>;
  removePrice: Action<{ planId: string; localityId: string }>;
  setFeaturedDays: Action<{ planId: string; includedFeaturedDays: number | null }>;
  setPack: Action<{ packId: string; days: number; price: number | null; isActive: boolean }>;
};

const NO_PRICE = "sin precio";

function priceText(price: PriceCell | null): string {
  return price
    ? `lista ${formatMoney(price.listPrice)} · fundador ${formatMoney(price.founderPrice)}`
    : NO_PRICE;
}

function featuredText(days: number | null): string {
  if (days === null) return "toda la vigencia";
  return days === 0 ? "ninguno" : `${days} días`;
}

function planLabel(plan: Plan): string {
  return `${plan.durationDays} días (${plan.code})`;
}

/** "Antes → después", para que se vea qué se está por cambiar. */
function Change({ before, after }: { before: string; after: string }) {
  return (
    <p className="rounded-lg bg-surface px-3 py-2 type-small text-text tabular-nums">
      <span className="text-text-muted">Antes:</span> {before}
      <br />
      <span className="text-text-muted">Después:</span> {after}
    </p>
  );
}

function EditPriceForm({
  plan,
  localityId,
  localityName,
  current,
  localityChoices,
  action,
  triggerLabel,
}: {
  plan: Plan;
  localityId: string | null;
  localityName: string;
  current: PriceCell | null;
  /** Al agregar un precio de localidad: entre cuáles se elige. */
  localityChoices?: { value: string; label: string }[];
  action: PricesActions["setPrice"];
  triggerLabel: string;
}) {
  const { state, run } = useAdminAction();
  const [chosen, setChosen] = useState("");
  const [list, setList] = useState<number | null>(current?.listPrice ?? null);
  const [founder, setFounder] = useState<number | null>(current?.founderPrice ?? null);
  const targetLocality = localityChoices ? chosen : localityId;
  const invalid =
    list === null ||
    founder === null ||
    list <= 0 ||
    founder <= 0 ||
    founder > list ||
    (localityChoices !== undefined && !chosen);
  const nextText =
    list !== null && founder !== null
      ? priceText({ listPrice: list, founderPrice: founder })
      : "completá los dos precios";
  const where = localityChoices
    ? (localityChoices.find((choice) => choice.value === chosen)?.label ?? "una localidad")
    : localityName;

  return (
    <ConfirmDialog
      trigger={
        <Button variant="secondary" size="md">
          {triggerLabel}
        </Button>
      }
      title={`Precio de ${planLabel(plan)}`}
      description={`Rige para ${where}. Afecta a las órdenes nuevas; las ya creadas no cambian.`}
      confirmLabel="Guardar precio"
      confirmDisabled={invalid}
      pending={state.status === "pending"}
      error={state.status === "error" ? state.message : undefined}
      onConfirm={async () => {
        if (invalid || list === null || founder === null) return false;
        const result = await run(() =>
          action({
            planId: plan.id,
            localityId: targetLocality === "" ? null : targetLocality,
            listPrice: list,
            founderPrice: founder,
          }),
        );
        return Boolean(result?.ok);
      }}
    >
      {localityChoices ? (
        <SelectField
          label="Localidad"
          value={chosen}
          onChange={setChosen}
          options={localityChoices}
          placeholder="Elegí una localidad"
        />
      ) : null}
      <MoneyField label="Precio de lista" prefix="$" value={list} onChange={setList} />
      <MoneyField
        label="Precio fundador"
        prefix="$"
        value={founder}
        onChange={setFounder}
        hint={
          list !== null && founder !== null && founder > list
            ? undefined
            : "No puede superar al de lista."
        }
        error={
          list !== null && founder !== null && founder > list
            ? "El fundador no puede superar al de lista."
            : undefined
        }
      />
      <Change before={priceText(current)} after={nextText} />
    </ConfirmDialog>
  );
}

function RemovePrice({
  plan,
  localityId,
  localityName,
  current,
  action,
}: {
  plan: Plan;
  localityId: string;
  localityName: string;
  current: PriceCell;
  action: PricesActions["removePrice"];
}) {
  const { state, run } = useAdminAction();
  return (
    <ConfirmDialog
      trigger={
        <Button variant="danger" size="md">
          Quitar
        </Button>
      }
      title={`Quitar el precio de ${localityName}`}
      description="Esa localidad pasa a usar el precio por defecto del plan."
      confirmLabel="Quitar precio"
      danger
      pending={state.status === "pending"}
      error={state.status === "error" ? state.message : undefined}
      onConfirm={async () => {
        const result = await run(() => action({ planId: plan.id, localityId }));
        return Boolean(result?.ok);
      }}
    >
      <Change
        before={priceText(current)}
        after={plan.defaultPrice ? `precio por defecto: ${priceText(plan.defaultPrice)}` : NO_PRICE}
      />
    </ConfirmDialog>
  );
}

function EditFeaturedDaysForm({
  plan,
  action,
}: {
  plan: Plan;
  action: PricesActions["setFeaturedDays"];
}) {
  const { state, run } = useAdminAction();
  const [whole, setWhole] = useState(plan.includedFeaturedDays === null);
  const [days, setDays] = useState<number | null>(plan.includedFeaturedDays ?? 0);
  const next = whole ? null : days;
  const invalid = !whole && (days === null || days < 0 || days > plan.durationDays);
  return (
    <ConfirmDialog
      trigger={
        <Button variant="text" size="md">
          Cambiar
        </Button>
      }
      title={`Destacado incluido en ${planLabel(plan)}`}
      description="Días de Destacado que se regalan con el plan. Rige para las órdenes nuevas."
      confirmLabel="Guardar"
      confirmDisabled={invalid}
      pending={state.status === "pending"}
      error={state.status === "error" ? state.message : undefined}
      onConfirm={async () => {
        if (invalid) return false;
        const result = await run(() => action({ planId: plan.id, includedFeaturedDays: next }));
        return Boolean(result?.ok);
      }}
    >
      <CheckboxRow label="Toda la vigencia" checked={whole} onChange={setWhole} />
      {whole ? null : (
        <MoneyField
          label="Días de Destacado"
          prefix="días"
          value={days}
          onChange={setDays}
          hint={`0 es ninguno. Hasta ${plan.durationDays}.`}
          error={
            days !== null && days > plan.durationDays ? "Supera la vigencia del plan." : undefined
          }
        />
      )}
      <Change
        before={featuredText(plan.includedFeaturedDays)}
        after={invalid ? "revisá los días" : featuredText(next)}
      />
    </ConfirmDialog>
  );
}

function EditPackForm({ pack, action }: { pack: Pack; action: PricesActions["setPack"] }) {
  const { state, run } = useAdminAction();
  const [days, setDays] = useState<number | null>(pack.days);
  const [price, setPrice] = useState<number | null>(pack.price);
  const [active, setActive] = useState(pack.isActive);
  const invalid = days === null || days <= 0;
  const text = (d: number | null, p: number | null, a: boolean) =>
    `${d ?? "?"} días · ${p === null ? NO_PRICE : formatMoney(p)} · ${a ? "a la venta" : "no se vende"}`;
  return (
    <ConfirmDialog
      trigger={
        <Button variant="secondary" size="md">
          Editar
        </Button>
      }
      title={`Paquete de ${pack.days} días`}
      description="Sin precio, el paquete no se vende. Rige para las órdenes nuevas."
      confirmLabel="Guardar paquete"
      confirmDisabled={invalid}
      pending={state.status === "pending"}
      error={state.status === "error" ? state.message : undefined}
      onConfirm={async () => {
        if (invalid || days === null) return false;
        const result = await run(() => action({ packId: pack.id, days, price, isActive: active }));
        return Boolean(result?.ok);
      }}
    >
      <MoneyField label="Días" prefix="días" value={days} onChange={setDays} />
      <MoneyField
        label="Precio"
        prefix="$"
        value={price}
        onChange={setPrice}
        optional
        hint="Dejalo vacío para no venderlo."
      />
      <CheckboxRow label="A la venta" checked={active} onChange={setActive} />
      <Change
        before={text(pack.days, pack.price, pack.isActive)}
        after={text(days, price, active)}
      />
    </ConfirmDialog>
  );
}

function PlanBlock({
  plan,
  table,
  actions,
}: {
  plan: Plan;
  table: PricingTable;
  actions: PricesActions;
}) {
  const used = new Set(plan.localityPrices.map((row) => row.localityId));
  const choices = table.localities
    .filter((locality) => !used.has(locality.id))
    .map((locality) => ({ value: locality.id, label: locality.name }));
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-border p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="type-h3 text-text">
          Plan de {plan.durationDays} días <span className="text-text-muted">({plan.code})</span>
        </h3>
        {plan.isActive ? null : <span className="type-small text-text-muted">Inactivo</span>}
      </div>
      <div className="flex flex-wrap items-center gap-2 type-small text-text">
        <span>
          Destacado incluido: <strong>{featuredText(plan.includedFeaturedDays)}</strong>
        </span>
        <EditFeaturedDays plan={plan} action={actions.setFeaturedDays} />
      </div>
      <AdminTable caption={`Precios del plan de ${plan.durationDays} días`}>
        <thead>
          <tr>
            <Th>Dónde rige</Th>
            <Th>Lista</Th>
            <Th>Fundador</Th>
            <Th>
              <span className="sr-only">Acciones</span>
            </Th>
          </tr>
        </thead>
        <tbody>
          <Tr>
            <Td>Por defecto</Td>
            <Td className="tabular-nums">
              {plan.defaultPrice ? formatMoney(plan.defaultPrice.listPrice) : NO_PRICE}
            </Td>
            <Td className="tabular-nums">
              {plan.defaultPrice ? formatMoney(plan.defaultPrice.founderPrice) : NO_PRICE}
            </Td>
            <Td>
              <EditPrice
                plan={plan}
                localityId={null}
                localityName="todas las localidades sin precio propio"
                current={plan.defaultPrice}
                action={actions.setPrice}
                triggerLabel={plan.defaultPrice ? "Editar" : "Cargar"}
              />
            </Td>
          </Tr>
          {plan.localityPrices.map((row) => (
            <Tr key={row.localityId}>
              <Td>{row.localityName}</Td>
              <Td className="tabular-nums">{formatMoney(row.price.listPrice)}</Td>
              <Td className="tabular-nums">{formatMoney(row.price.founderPrice)}</Td>
              <Td>
                <div className="flex gap-2">
                  <EditPrice
                    plan={plan}
                    localityId={row.localityId}
                    localityName={row.localityName}
                    current={row.price}
                    action={actions.setPrice}
                    triggerLabel="Editar"
                  />
                  <RemovePrice
                    plan={plan}
                    localityId={row.localityId}
                    localityName={row.localityName}
                    current={row.price}
                    action={actions.removePrice}
                  />
                </div>
              </Td>
            </Tr>
          ))}
        </tbody>
      </AdminTable>
      {choices.length ? (
        <div>
          <EditPrice
            plan={plan}
            localityId={null}
            localityName="una localidad"
            current={null}
            localityChoices={choices}
            action={actions.setPrice}
            triggerLabel="Agregar precio de una localidad"
          />
        </div>
      ) : null}
      {plan.defaultPrice === null && plan.localityPrices.length === 0 ? (
        <p role="status" className="type-small text-danger">
          Este plan no tiene ningún precio: no se ofrece y no se pueden crear órdenes con él.
        </p>
      ) : null}
    </section>
  );
}

export function PricesBoard({ table, actions }: { table: PricingTable; actions: PricesActions }) {
  return (
    <div className="flex flex-col gap-6">
      <AdminSection
        id="plans"
        title="Planes"
        description="Una localidad sin precio propio usa el precio por defecto. Una localidad sin ningún precio (ni propio ni por defecto) no puede crear órdenes: el dueño no puede pagar."
      >
        <div className="flex flex-col gap-4">
          {table.plans.map((plan) => (
            <PlanBlock key={plan.id} plan={plan} table={table} actions={actions} />
          ))}
        </div>
      </AdminSection>
      <AdminSection
        id="packs"
        title="Paquetes de Destacado"
        description="Días sueltos de Destacado para un aviso activo. Sin precio, no se venden."
      >
        {table.packs.length === 0 ? (
          <AdminEmpty title="No hay paquetes" />
        ) : (
          <AdminTable caption="Paquetes de días destacados">
            <thead>
              <tr>
                <Th>Días</Th>
                <Th>Precio</Th>
                <Th>Estado</Th>
                <Th>
                  <span className="sr-only">Acciones</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {table.packs.map((pack) => (
                <Tr key={pack.id}>
                  <Td className="tabular-nums">{pack.days}</Td>
                  <Td className="tabular-nums">
                    {pack.price === null ? NO_PRICE : formatMoney(pack.price)}
                  </Td>
                  <Td>{pack.isActive ? "A la venta" : "No se vende"}</Td>
                  <Td>
                    <EditPack pack={pack} action={actions.setPack} />
                  </Td>
                </Tr>
              ))}
            </tbody>
          </AdminTable>
        )}
      </AdminSection>
    </div>
  );
}

const EditPrice = withDraftReset(EditPriceForm);
const EditFeaturedDays = withDraftReset(EditFeaturedDaysForm);
const EditPack = withDraftReset(EditPackForm);
