"use client";

import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";

/** Pantalla de error del sitio: mensaje, reintentar y ayuda. */
export function ErrorScreen({ onRetry, digest }: { onRetry: () => void; digest?: string }) {
  return (
    <div className="mx-auto flex w-full max-w-form flex-1 items-center px-4 py-12">
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <TriangleAlert aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle>
            <h1 className="type-h1">Tuvimos un problema al cargar esta pantalla</h1>
          </EmptyTitle>
          <EmptyDescription>
            Quedate tranquilo: el fallo quedó registrado automáticamente. Probá recargar en unos
            segundos.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent className="max-w-md gap-3">
          <Button block onClick={onRetry}>
            Intentar de nuevo
          </Button>
          <Button asChild variant="text" size="md">
            <Link href="/ayuda">Necesito ayuda</Link>
          </Button>
          {digest ? (
            <p className="type-caption font-normal text-text-muted">Código del error: {digest}</p>
          ) : null}
        </EmptyContent>
      </Empty>
    </div>
  );
}
