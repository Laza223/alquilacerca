"use client";

import { AlertDialog } from "radix-ui";
import { createContext, use, useEffect, useRef, useState } from "react";
import type * as React from "react";
import { Button } from "@/components/ui/button";

/** Lo avisa un diálogo que se cerró sin guardar (Cancelar, Escape o tocar afuera). */
const DiscardContext = createContext<(() => void) | null>(null);

/**
 * Envuelve un formulario que vive en un `ConfirmDialog` para que, si se cancela, lo escrito se
 * descarte: la próxima vez abre con el valor guardado y no con un borrador que parece real. Vuelve
 * a montar el formulario y devuelve el foco al botón que abrió el diálogo.
 */
export function withDraftReset<P extends object>(Form: React.ComponentType<P>) {
  function DraftReset(props: P) {
    const [generation, setGeneration] = useState(0);
    const box = useRef<HTMLDivElement>(null);
    const refocus = useRef<number | null>(null);
    useEffect(() => {
      const index = refocus.current;
      if (index === null) return;
      refocus.current = null;
      const triggers = box.current?.querySelectorAll<HTMLElement>('[aria-haspopup="dialog"]');
      triggers?.[index]?.focus();
    }, [generation]);
    function discard() {
      const triggers = Array.from(
        box.current?.querySelectorAll<HTMLElement>('[aria-haspopup="dialog"]') ?? [],
      );
      const open = triggers.findIndex(
        (trigger) => trigger.getAttribute("aria-expanded") === "true",
      );
      refocus.current = open === -1 ? null : open;
      setGeneration((value) => value + 1);
    }
    return (
      <DiscardContext value={discard}>
        <div ref={box} className="contents">
          <Form key={generation} {...props} />
        </div>
      </DiscardContext>
    );
  }
  DraftReset.displayName = `withDraftReset(${Form.displayName ?? Form.name})`;
  return DraftReset;
}

/**
 * Pide confirmación antes de una acción. `onConfirm` devuelve si salió bien: si no, el diálogo
 * queda abierto con el error a la vista.
 */
export function ConfirmDialog({
  trigger,
  title,
  description,
  confirmLabel,
  danger = false,
  pending = false,
  error,
  children,
  onConfirm,
  confirmDisabled = false,
}: {
  trigger: React.ReactNode;
  title: string;
  description?: React.ReactNode;
  confirmLabel: string;
  danger?: boolean;
  pending?: boolean;
  error?: string;
  children?: React.ReactNode;
  onConfirm: () => Promise<boolean>;
  confirmDisabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const discard = use(DiscardContext);
  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        // Cerrar por acá es cancelar: al guardar bien se cierra con `setOpen` directo.
        if (!next) discard?.();
      }}
    >
      <AlertDialog.Trigger asChild>{trigger}</AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-text/50" />
        <AlertDialog.Content className="shadow-lg fixed inset-x-4 top-1/2 z-50 mx-auto flex max-h-[85vh] max-w-form -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-2xl bg-bg p-5 outline-none">
          <AlertDialog.Title className="type-h2 text-text">{title}</AlertDialog.Title>
          {description ? (
            <AlertDialog.Description asChild>
              <div className="type-body text-text-muted">{description}</div>
            </AlertDialog.Description>
          ) : (
            <AlertDialog.Description className="sr-only">{title}</AlertDialog.Description>
          )}
          {children}
          {error ? (
            <p role="alert" className="type-small text-danger">
              {error}
            </p>
          ) : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <AlertDialog.Cancel asChild>
              <Button variant="secondary" size="md" disabled={pending}>
                Cancelar
              </Button>
            </AlertDialog.Cancel>
            <Button
              variant={danger ? "danger" : "primary"}
              size="md"
              disabled={pending || confirmDisabled}
              onClick={async () => {
                if (await onConfirm()) setOpen(false);
              }}
            >
              {pending ? "Guardando…" : confirmLabel}
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
