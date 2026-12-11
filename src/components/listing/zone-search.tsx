"use client";

import { MapPin, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { cn } from "cn";
import { Input } from "@/components/ui/input";
import type { ZoneSuggestion } from "@/modules/geo/zones";

/**
 * Buscador de localidades y barrios. Tolera acentos y errores de tipeo
 * (la búsqueda la hace el servidor con trigramas).
 */
export function ZoneSearch({ className }: { className?: string }) {
  const router = useRouter();
  const id = useId();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{ q: string; items: ZoneSuggestion[] }>({
    q: "",
    items: [],
  });
  const [activeIndex, setActiveIndex] = useState(-1);
  const [open, setOpen] = useState(false);

  const trimmed = query.trim();
  useEffect(() => {
    if (trimmed.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/zonas?q=${encodeURIComponent(trimmed)}`, { signal: controller.signal })
        .then((response) => (response.ok ? (response.json() as Promise<ZoneSuggestion[]>) : []))
        .then((items) => {
          setResults({ q: trimmed, items });
          setActiveIndex(-1);
        })
        .catch(() => undefined);
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed]);

  const items = trimmed.length >= 2 && results.q === trimmed ? results.items : [];
  const showList = open && trimmed.length >= 2 && results.q === trimmed;
  const go = (item: ZoneSuggestion) => {
    setOpen(false);
    router.push(item.path);
  };

  return (
    <div className={cn("relative w-full", className)}>
      <label htmlFor={id} className="sr-only">
        Buscá tu localidad o barrio
      </label>
      <Search
        className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-text-muted"
        aria-hidden
      />
      <Input
        id={id}
        role="combobox"
        aria-expanded={showList}
        aria-controls={`${id}-lista`}
        aria-autocomplete="list"
        aria-activedescendant={activeIndex >= 0 ? `${id}-opcion-${activeIndex}` : undefined}
        autoComplete="off"
        placeholder="¿Dónde buscás? Ej: Luján, Moreno, Pilar…"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setActiveIndex((i) => Math.min(items.length - 1, i + 1));
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActiveIndex((i) => Math.max(-1, i - 1));
          } else if (event.key === "Enter") {
            const item = items[activeIndex >= 0 ? activeIndex : 0];
            if (item) {
              event.preventDefault();
              go(item);
            }
          } else if (event.key === "Escape") {
            setOpen(false);
          }
        }}
        className="bg-card pl-10 shadow-card"
      />
      {showList && (
        <ul
          id={`${id}-lista`}
          role="listbox"
          aria-label="Zonas"
          className="absolute inset-x-0 top-full z-20 mt-1 max-h-80 overflow-y-auto rounded-lg border border-border bg-card py-1 shadow-soft"
        >
          {items.length === 0 ? (
            <li className="px-4 py-3 type-small text-text-muted" role="presentation">
              No encontramos esa zona. Probá con el nombre de la localidad.
            </li>
          ) : (
            items.map((item, index) => (
              <li
                key={item.path}
                id={`${id}-opcion-${index}`}
                role="option"
                aria-selected={index === activeIndex}
                onMouseDown={(event) => {
                  event.preventDefault();
                  go(item);
                }}
                className={cn(
                  "flex min-h-11 cursor-pointer items-center gap-3 px-4 py-2 text-left",
                  index === activeIndex ? "bg-primary-tint" : "hover:bg-surface",
                )}
              >
                <MapPin className="size-4 shrink-0 text-text-muted" aria-hidden />
                <span className="flex flex-col">
                  <span className="type-body text-text">{item.name}</span>
                  <span className="type-small text-text-muted">
                    {item.kind === "neighborhood"
                      ? `Barrio de ${item.localityName}`
                      : item.isActive
                        ? "Localidad"
                        : "Localidad · todavía no llegamos"}
                  </span>
                </span>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
