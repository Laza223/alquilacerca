"use client";

import type { ActionResult } from "@/modules/auth/guards";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "./confirm-dialog";
import { useAdminAction } from "./use-admin-action";

/**
 * Botón que corre una acción de admin (siempre con confirmación). Se puede usar desde una página
 * del servidor: recibe la acción y su entrada, no una función armada en el navegador.
 */
export function ActionButton<I, T>({
  action,
  input,
  label,
  variant = "secondary",
  confirmTitle,
  confirmDescription,
  confirmLabel,
  danger = false,
  successMessage,
}: {
  action: (input: I) => Promise<ActionResult<T>>;
  input: I;
  label: string;
  variant?: "primary" | "secondary" | "danger" | "text";
  confirmTitle: string;
  confirmDescription?: string;
  confirmLabel?: string;
  danger?: boolean;
  successMessage?: string;
}) {
  const { state, run } = useAdminAction();
  return (
    <div className="flex flex-col gap-1">
      <ConfirmDialog
        trigger={
          <Button variant={variant} size="md">
            {label}
          </Button>
        }
        title={confirmTitle}
        description={confirmDescription}
        confirmLabel={confirmLabel ?? label}
        danger={danger}
        pending={state.status === "pending"}
        error={state.status === "error" ? state.message : undefined}
        onConfirm={async () => {
          const result = await run(() => action(input), { successMessage });
          return Boolean(result?.ok);
        }}
      />
      {state.status === "done" && state.message ? (
        <p role="status" className="type-small text-primary">
          {state.message}
        </p>
      ) : null}
    </div>
  );
}
