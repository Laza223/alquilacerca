"use client";

import { Home, Info, ShieldAlert, Trash2 } from "lucide-react";
import { useState } from "react";
import { Logo } from "@/components/brand/logo";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge, HighlightBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { formatMoney } from "@/lib/money";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 border-b border-border pb-8">
      <h2 className="type-h2 text-text">{title}</h2>
      {children}
    </section>
  );
}

export function ComponentGallery() {
  const [selected, setSelected] = useState<string[]>(["Acepta mascotas"]);
  const toggle = (label: string) =>
    setSelected((current) =>
      current.includes(label) ? current.filter((l) => l !== label) : [...current, label],
    );

  return (
    <div className="mx-auto flex w-full max-w-content flex-col gap-8 px-4 py-8">
      <h1 className="type-h1">Componentes base</h1>

      <Section title="Logo">
        <div className="flex flex-wrap items-end gap-6">
          <Logo variant="horizontal" size="md" />
          <Logo variant="vertical" size="sm" />
          <Logo variant="mark" size="md" />
          <Logo variant="mark" height={24} />
          <Logo variant="mark" height={16} />
        </div>
        <div className="flex flex-wrap items-center gap-6 rounded-xl bg-text p-4 text-white">
          <Logo variant="horizontal" theme="mono" size="md" />
          <Logo variant="mark" theme="mono" size="sm" />
        </div>
      </Section>

      <Section title="Tipografía">
        <p className="type-eyebrow text-primary">Dueño directo · sin inmobiliarias</p>
        <p className="type-display">Alquileres dueño directo en tu zona</p>
        <p className="type-h1">Título de página</p>
        <p className="type-h2">Título de sección</p>
        <p className="type-h3">Título de tarjeta</p>
        <p className="type-price">{formatMoney(450000)}</p>
        <p className="type-price-card">{formatMoney(380000)}</p>
        <p className="type-body">Texto general del sitio, en Inter de 16 píxeles.</p>
        <p className="type-small text-text-muted">Datos de apoyo · Expensas {formatMoney(85000)}</p>
        <p className="type-caption">Etiqueta</p>
      </Section>

      <Section title="Botones">
        <div className="flex max-w-sm flex-col gap-3">
          <Button>Publicar mi propiedad</Button>
          <Button variant="secondary">Guardar borrador</Button>
          <Button variant="tertiary">Acción de apoyo</Button>
          <Button variant="text" size="md">
            Ver todos los alquileres →
          </Button>
          <Button variant="whatsapp">Contactar por WhatsApp</Button>
          <Button variant="danger">
            <Trash2 aria-hidden="true" />
            Dar de baja
          </Button>
          <Button disabled>Deshabilitado</Button>
        </div>
      </Section>

      <Section title="Campo">
        <div className="flex max-w-form flex-col gap-6">
          <Field>
            <FieldLabel htmlFor="demo-precio">Precio del alquiler</FieldLabel>
            <Input id="demo-precio" inputMode="numeric" placeholder="450.000" />
            <FieldDescription>Por mes, en pesos.</FieldDescription>
          </Field>
          <Field data-invalid>
            <FieldLabel htmlFor="demo-telefono">WhatsApp</FieldLabel>
            <Input id="demo-telefono" defaultValue="15 2345" aria-invalid />
            <FieldError>Revisá el teléfono: va sin 0 y sin 15.</FieldError>
          </Field>
        </div>
      </Section>

      <Section title="Chips y etiquetas">
        <div className="flex flex-wrap gap-2">
          {["Acepta mascotas", "Sin expensas", "Con cochera"].map((label) => (
            <Chip key={label} selected={selected.includes(label)} onClick={() => toggle(label)}>
              {label}
            </Chip>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <HighlightBadge label="Destacado" />
          <HighlightBadge label="Más elegido" />
          <HighlightBadge label="90% OFF de estreno" />
          <Badge variant="neutral">Borrador</Badge>
          <Badge variant="neutral">Pausado</Badge>
          <Badge variant="published">Publicado</Badge>
          <Badge variant="removed">Dado de baja</Badge>
        </div>
      </Section>

      <Section title="Avisos">
        <Alert variant="warning">
          <ShieldAlert aria-hidden="true" />
          <AlertTitle>Antes de transferir</AlertTitle>
          <AlertDescription>
            No mandes señas antes de visitar la propiedad y comprobar quién es el dueño.
          </AlertDescription>
        </Alert>
        <Alert>
          <Info aria-hidden="true" />
          <AlertDescription>
            El mapa muestra una zona aproximada, no la dirección exacta.
          </AlertDescription>
        </Alert>
      </Section>

      <Section title="Hoja inferior">
        <Drawer>
          <DrawerTrigger asChild>
            <Button variant="secondary" className="self-start">
              Abrir filtros
            </Button>
          </DrawerTrigger>
          <DrawerContent>
            <DrawerHeader>
              <DrawerTitle>Filtros</DrawerTitle>
              <DrawerDescription>Elegí qué querés ver.</DrawerDescription>
            </DrawerHeader>
            <div className="flex flex-wrap gap-2 px-4">
              <Chip selected>Departamentos</Chip>
              <Chip>Casas</Chip>
            </div>
            <DrawerFooter>
              <Button>Ver 12 propiedades</Button>
              <DrawerClose asChild>
                <Button variant="text" size="md">
                  Cerrar
                </Button>
              </DrawerClose>
            </DrawerFooter>
          </DrawerContent>
        </Drawer>
      </Section>

      <Section title="Silueta de carga">
        <div className="grid max-w-sm gap-3" aria-busy="true" aria-label="Cargando propiedades">
          <Skeleton className="aspect-[4/3] w-full rounded-xl" />
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-4 w-48" />
        </div>
      </Section>

      <Section title="Estado vacío">
        <Empty className="border border-dashed border-border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Home aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>Todavía no hay propiedades con esos filtros</EmptyTitle>
            <EmptyDescription>Probá sacando algún filtro.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="secondary">Quitar filtros</Button>
          </EmptyContent>
        </Empty>
      </Section>
    </div>
  );
}
