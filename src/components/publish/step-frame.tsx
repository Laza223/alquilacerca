"use client";

import { ArrowLeft, WifiOff } from "lucide-react";
import Link from "next/link";
import type * as React from "react";
import { Button } from "@/components/ui/button";
import { PUBLISH_STEPS, stepIndex, type PublishStep } from "@/modules/listings/validation";
import { usePublishFlow } from "./publish-flow";
import { UploadStatusLine } from "./upload-status";

/** Barra de avance: línea fina arriba del quiz, sin números de paso (DESIGN.md). */
export function ProgressBar({ step }: { step: PublishStep }) {
  const value = Math.round(((stepIndex(step) + 1) / PUBLISH_STEPS.length) * 100);
  return (
    <div
      className="h-1 w-full bg-surface"
      role="progressbar"
      aria-label="Avance de la publicación"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
    >
      <div
        className="h-full bg-primary transition-[width] duration-200 motion-reduce:transition-none"
        style={{ width: `${value}%` }}
      />
    </div>
  );
}

export function OfflineNotice() {
  return (
    <div
      role="status"
      className="flex items-start gap-2 rounded-lg border border-border bg-surface px-3 py-2 type-small text-text"
    >
      <WifiOff className="mt-0.5 size-4 shrink-0 text-text-muted" aria-hidden />
      Sin conexión. Guardamos lo que cargaste y lo mandamos cuando vuelva la conexión.
    </div>
  );
}

export type PrimaryAction = {
  label: string;
  /** Texto al editar un aviso publicado, si no es "Guardar cambios". */
  editLabel?: string;
  onClick?: () => void;
  disabled?: boolean;
  pending?: boolean;
  pendingLabel?: string;
};

type StepFrameProps = {
  step: PublishStep;
  title: string;
  description?: React.ReactNode;
  backHref?: string | null;
  primary?: PrimaryAction | null;
  /** Mensaje general del formulario (por ejemplo, un error del servidor). */
  formError?: string | null;
  offline?: boolean;
  children: React.ReactNode;
};

/**
 * Marco común de las pantallas del quiz: barra de avance, "Atrás", título y botón principal fijo
 * abajo (DESIGN.md, "Barra fija inferior"). Cada paso guarda solo.
 *
 * Al editar un aviso publicado no hay barra de avance, "Atrás" vuelve al índice de edición y el
 * botón dice "Guardar cambios".
 */
export function StepFrame({
  step,
  title,
  description,
  backHref,
  primary,
  formError,
  offline,
  children,
}: StepFrameProps) {
  const flow = usePublishFlow();
  const editing = flow.mode === "edit";
  const back = editing ? flow.backHref : backHref;
  const action =
    primary && editing && flow.primaryLabel
      ? { ...primary, label: primary.editLabel ?? flow.primaryLabel }
      : primary;
  return (
    <div className="flex flex-1 flex-col">
      {editing ? null : <ProgressBar step={step} />}
      {/* Al editar, la página de Mi cuenta ya pone el ancho y los márgenes. */}
      <div
        data-step-body
        className={
          editing
            ? "flex flex-1 flex-col gap-6 pb-32"
            : "mx-auto flex w-full max-w-form flex-1 flex-col gap-6 px-4 pt-4 pb-32"
        }
      >
        <div className="flex min-h-11 items-center justify-between gap-2">
          {back ? (
            <Button asChild variant="text" size="md" className="-ml-2">
              <Link href={back}>
                <ArrowLeft aria-hidden />
                Atrás
              </Link>
            </Button>
          ) : (
            <span />
          )}
          <UploadStatusLine />
        </div>
        <header className="flex flex-col gap-2">
          <h1 className="type-h1 text-balance text-text">{title}</h1>
          {description ? <div className="type-body text-text-muted">{description}</div> : null}
        </header>
        {offline ? <OfflineNotice /> : null}
        {children}
        {formError ? (
          <p role="alert" className="type-small text-danger">
            {formError}
          </p>
        ) : null}
      </div>
      {action ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-soft backdrop-blur">
          <div className="mx-auto w-full max-w-form">
            <Button
              type="button"
              block
              onClick={action.onClick}
              disabled={action.disabled || action.pending}
              aria-busy={action.pending || undefined}
            >
              {action.pending ? (action.pendingLabel ?? "Guardando…") : action.label}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
