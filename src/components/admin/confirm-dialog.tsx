"use client";

import { AlertDialog } from "radix-ui";
import { useState } from "react";
import type * as React from "react";
import { Button } from "@/components/ui/button";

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
  return (
    <AlertDialog.Root open={open} onOpenChange={setOpen}>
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
