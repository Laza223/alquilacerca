import type * as React from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";

/** Título de una pantalla de admin, con una línea de ayuda y, si hace falta, un "volver". */
export function AdminPageHeader({
  title,
  description,
  back,
  actions,
}: {
  title: string;
  description?: React.ReactNode;
  back?: { href: string; label: string };
  actions?: React.ReactNode;
}) {
  return (
    <header className="flex flex-col gap-2">
      {back ? (
        <Link
          href={back.href}
          className="inline-flex min-h-11 w-fit items-center gap-1 type-small text-primary hover:underline"
        >
          <ChevronLeft className="size-4" aria-hidden />
          {back.label}
        </Link>
      ) : null}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="min-w-0 type-h1 [overflow-wrap:anywhere] text-text">{title}</h1>
        {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
      </div>
      {description ? <p className="type-body text-text-muted">{description}</p> : null}
    </header>
  );
}

/** Bloque con título dentro de una pantalla de admin. */
export function AdminSection({
  title,
  description,
  children,
  id,
}: {
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
  id?: string;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 id={id} className="type-h2 text-text">
          {title}
        </h2>
        {description ? <p className="type-small text-text-muted">{description}</p> : null}
      </div>
      {children}
    </section>
  );
}

/** Lista de datos "etiqueta: valor", en dos columnas desde tablet. */
export function DataList({
  items,
}: {
  items: readonly { label: string; value: React.ReactNode }[];
}) {
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
      {items.map((item) => (
        <div key={item.label} className="flex min-w-0 flex-col gap-0.5">
          <dt className="type-small text-text-muted">{item.label}</dt>
          <dd className="break-words text-text">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Lista vacía de una pantalla de admin. */
export function AdminEmpty({ title, description }: { title: string; description?: string }) {
  return (
    <div className="flex flex-col items-center gap-1 rounded-xl border border-dashed border-border p-6 text-center">
      <p className="type-h3 text-text">{title}</p>
      {description ? <p className="type-small text-text-muted">{description}</p> : null}
    </div>
  );
}
