"use client";

import { SlidersHorizontal } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { parseMoneyInput } from "@/lib/money";
import {
  buildCatalogUrl,
  countExtraFilters,
  filtersToSearchParams,
  MIN_ROOMS_OPTIONS,
  type CatalogFilters,
} from "@/modules/listings/filters";
import {
  GUARANTEE_LABELS,
  GUARANTEES,
  isCommercial,
  PROPERTY_TYPE_LABELS,
  PROPERTY_TYPES,
  type Guarantee,
  type PropertyType,
} from "@/modules/listings/labels";

export type FilterZoneOption = {
  provinceSlug: string;
  slug: string;
  name: string;
  neighborhoods: { slug: string; name: string }[];
};

type FilterSheetProps = {
  filters: CatalogFilters;
  zones: FilterZoneOption[];
};

const groupDigits = (value: number | undefined) =>
  value === undefined ? "" : value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");

/** Saca los filtros que no aplican al tipo elegido (locales y oficinas no tienen ambientes). */
function normalize(filters: CatalogFilters): CatalogFilters {
  const next: CatalogFilters = { ...filters, page: 1 };
  const commercial = next.propertyType ? isCommercial(next.propertyType) : false;
  if (commercial) {
    delete next.minRooms;
    delete next.pets;
  } else {
    delete next.minArea;
  }
  if (!next.localitySlug) delete next.neighborhoodSlug;
  if (next.priceMin === undefined && next.priceMax === undefined) delete next.currency;
  else next.currency ??= "ARS";
  return next;
}

function useLiveCount(filters: CatalogFilters, enabled: boolean) {
  const [state, setState] = useState<{ key: string; count: number | null }>({
    key: "",
    count: null,
  });
  const query = filtersToSearchParams(filters, {
    includeZone: true,
    includePage: false,
  }).toString();
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/avisos/contar?${query}`, { signal: controller.signal })
        .then((response) => (response.ok ? (response.json() as Promise<{ count: number }>) : null))
        .then((data) => setState({ key: query, count: data?.count ?? null }))
        .catch(() => undefined);
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, enabled]);
  return state.key === query ? state.count : null;
}

/**
 * Hoja de filtros (P-03). Muestra cuántos avisos quedan antes de aplicar.
 * Al aplicar, arma la dirección con `buildCatalogUrl`: con localidad va a la página de zona.
 */
export function FilterSheet({ filters, zones }: FilterSheetProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<CatalogFilters>(filters);
  const normalized = normalize(draft);
  const count = useLiveCount(normalized, open);
  const ids = useId();
  const active = countExtraFilters(filters);
  const commercial = draft.propertyType ? isCommercial(draft.propertyType) : false;
  const zone = zones.find((z) => z.slug === draft.localitySlug);

  const update = (patch: Partial<CatalogFilters>) =>
    setDraft((current) => ({ ...current, ...patch }));
  const toggle = <K extends "pets" | "noExpenses" | "garage">(key: K) =>
    setDraft((current) => {
      const next = { ...current };
      if (next[key]) delete next[key];
      else next[key] = true;
      return next;
    });
  const setAmount = (key: "priceMin" | "priceMax" | "minArea", text: string) =>
    setDraft((current) => {
      const next = { ...current };
      const value = parseMoneyInput(text);
      if (value === null || value === 0) delete next[key];
      else next[key] = value;
      return next;
    });
  const toggleGuarantee = (value: Guarantee) =>
    setDraft((current) => {
      const set = new Set(current.guarantees ?? []);
      if (set.has(value)) set.delete(value);
      else set.add(value);
      const next = { ...current };
      const list = GUARANTEES.filter((g) => set.has(g));
      if (list.length) next.guarantees = list;
      else delete next.guarantees;
      return next;
    });

  const clear = () =>
    setDraft({
      provinceSlug: filters.provinceSlug,
      sort: filters.sort,
      page: 1,
      ...(filters.localitySlug ? { localitySlug: filters.localitySlug } : {}),
    });

  const apply = () => {
    setOpen(false);
    router.push(buildCatalogUrl(normalized));
  };

  const label = (id: string) => `${ids}-${id}`;

  return (
    <Drawer
      open={open}
      onOpenChange={(next) => {
        if (next) setDraft(filters);
        setOpen(next);
      }}
    >
      <DrawerTrigger asChild>
        <Chip selected={active > 0}>
          <SlidersHorizontal aria-hidden />
          {active > 0 ? `Filtros (${active})` : "Filtros"}
        </Chip>
      </DrawerTrigger>
      <DrawerContent className="data-[vaul-drawer-direction=bottom]:max-h-[90vh]">
        <div className="mx-auto flex min-h-0 w-full max-w-form flex-1 flex-col">
          <DrawerHeader className="text-left">
            <DrawerTitle>Filtros</DrawerTitle>
            <DrawerDescription className="sr-only">
              Elegí qué buscás. Antes de aplicar te mostramos cuántas propiedades quedan.
            </DrawerDescription>
          </DrawerHeader>

          <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-4 pb-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <label htmlFor={label("localidad")} className="type-small font-medium text-text">
                  Localidad
                </label>
                <select
                  id={label("localidad")}
                  value={draft.localitySlug ?? ""}
                  onChange={(event) => {
                    const value = event.target.value;
                    setDraft((current) => {
                      const next = { ...current };
                      delete next.neighborhoodSlug;
                      if (value) next.localitySlug = value;
                      else delete next.localitySlug;
                      return next;
                    });
                  }}
                  className="h-12 rounded-lg border border-border-strong bg-surface px-3 text-base text-text outline-none focus-visible:border-primary focus-visible:bg-card focus-visible:ring-4 focus-visible:ring-primary/15"
                >
                  <option value="">Todas</option>
                  {zones.map((z) => (
                    <option key={z.slug} value={z.slug}>
                      {z.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-2">
                <label htmlFor={label("barrio")} className="type-small font-medium text-text">
                  Barrio
                </label>
                <select
                  id={label("barrio")}
                  value={draft.neighborhoodSlug ?? ""}
                  disabled={!zone || zone.neighborhoods.length === 0}
                  onChange={(event) => {
                    const value = event.target.value;
                    setDraft((current) => {
                      const next = { ...current };
                      if (value) next.neighborhoodSlug = value;
                      else delete next.neighborhoodSlug;
                      return next;
                    });
                  }}
                  className="h-12 rounded-lg border border-border-strong bg-surface px-3 text-base text-text outline-none focus-visible:border-primary focus-visible:bg-card focus-visible:ring-4 focus-visible:ring-primary/15 disabled:opacity-60"
                >
                  <option value="">{zone ? "Todos" : "Elegí una localidad"}</option>
                  {zone?.neighborhoods.map((n) => (
                    <option key={n.slug} value={n.slug}>
                      {n.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 type-small font-medium text-text">Tipo de propiedad</legend>
              <div className="flex flex-wrap gap-2">
                {PROPERTY_TYPES.map((type: PropertyType) => (
                  <Chip
                    key={type}
                    selected={draft.propertyType === type}
                    onClick={() =>
                      setDraft((current) => {
                        const next = { ...current };
                        if (next.propertyType === type) delete next.propertyType;
                        else next.propertyType = type;
                        return next;
                      })
                    }
                  >
                    {PROPERTY_TYPE_LABELS[type].plural}
                  </Chip>
                ))}
              </div>
            </fieldset>

            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 type-small font-medium text-text">Precio por mes</legend>
              <div className="flex gap-2">
                {(["ARS", "USD"] as const).map((currency) => (
                  <Chip
                    key={currency}
                    selected={(draft.currency ?? "ARS") === currency}
                    onClick={() => update({ currency })}
                  >
                    {currency === "ARS" ? "Pesos" : "Dólares"}
                  </Chip>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor={label("min")} className="type-small text-text-muted">
                    Desde
                  </label>
                  <Input
                    id={label("min")}
                    inputMode="numeric"
                    placeholder="Mínimo"
                    value={groupDigits(draft.priceMin)}
                    onChange={(event) => setAmount("priceMin", event.target.value)}
                    className="tabular-nums"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor={label("max")} className="type-small text-text-muted">
                    Hasta
                  </label>
                  <Input
                    id={label("max")}
                    inputMode="numeric"
                    placeholder="Máximo"
                    value={groupDigits(draft.priceMax)}
                    onChange={(event) => setAmount("priceMax", event.target.value)}
                    className="tabular-nums"
                  />
                </div>
              </div>
            </fieldset>

            {!commercial && (
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 type-small font-medium text-text">Ambientes</legend>
                <div className="flex flex-wrap gap-2">
                  {MIN_ROOMS_OPTIONS.map((rooms) => (
                    <Chip
                      key={rooms}
                      selected={draft.minRooms === rooms}
                      onClick={() =>
                        setDraft((current) => {
                          const next = { ...current };
                          if (next.minRooms === rooms) delete next.minRooms;
                          else next.minRooms = rooms;
                          return next;
                        })
                      }
                    >
                      {rooms === 1 ? "1 o más" : `${rooms} o más`}
                    </Chip>
                  ))}
                </div>
              </fieldset>
            )}

            {commercial && (
              <div className="flex flex-col gap-2">
                <label htmlFor={label("superficie")} className="type-small font-medium text-text">
                  Superficie mínima (m²)
                </label>
                <Input
                  id={label("superficie")}
                  inputMode="numeric"
                  placeholder="Por ejemplo, 40"
                  value={draft.minArea ?? ""}
                  onChange={(event) => setAmount("minArea", event.target.value)}
                  className="tabular-nums"
                />
              </div>
            )}

            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 type-small font-medium text-text">Condiciones</legend>
              <div className="flex flex-wrap gap-2">
                {!commercial && (
                  <Chip selected={Boolean(draft.pets)} onClick={() => toggle("pets")}>
                    Acepta mascotas
                  </Chip>
                )}
                <Chip selected={Boolean(draft.noExpenses)} onClick={() => toggle("noExpenses")}>
                  Sin expensas
                </Chip>
                <Chip selected={Boolean(draft.garage)} onClick={() => toggle("garage")}>
                  Con cochera
                </Chip>
              </div>
            </fieldset>

            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 type-small font-medium text-text">Garantía aceptada</legend>
              <div className="flex flex-wrap gap-2">
                {GUARANTEES.map((value) => (
                  <Chip
                    key={value}
                    selected={draft.guarantees?.includes(value) ?? false}
                    onClick={() => toggleGuarantee(value)}
                  >
                    {GUARANTEE_LABELS[value]}
                  </Chip>
                ))}
              </div>
            </fieldset>
          </div>

          <DrawerFooter className="flex-row border-t border-border">
            <Button variant="text" size="lg" onClick={clear} className="shrink-0">
              Limpiar
            </Button>
            <Button size="lg" className="flex-1" onClick={apply} aria-live="polite">
              {count === null
                ? "Ver propiedades"
                : count === 0
                  ? "No hay propiedades con esos filtros"
                  : count === 1
                    ? "Ver 1 propiedad"
                    : `Ver ${count} propiedades`}
            </Button>
          </DrawerFooter>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
