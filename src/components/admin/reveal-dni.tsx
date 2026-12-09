"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/modules/auth/guards";
import { ConfirmDialog } from "./confirm-dialog";
import { useAdminAction } from "./use-admin-action";

/**
 * El DNI se muestra oculto. Verlo es una acción con confirmación que queda registrada con quién
 * lo vio y cuándo (moderacion-y-privacidad.md, "DNI").
 */
export function RevealDni<I>({
  action,
  input,
}: {
  action: (input: I) => Promise<ActionResult<{ dni: string }>>;
  input: I;
}) {
  const { state, run } = useAdminAction();
  const [dni, setDni] = useState<string | null>(null);
  if (dni) {
    return (
      <span className="font-semibold text-text tabular-nums" data-testid="dni-visible">
        {dni}
      </span>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span aria-label="DNI oculto" className="text-text-muted">
        ••••••••
      </span>
      <ConfirmDialog
        trigger={
          <Button variant="text" size="md">
            Ver DNI
          </Button>
        }
        title="¿Ver el DNI?"
        description="Queda registrado que lo viste, con la fecha y la hora. Miralo solo si lo necesitás para resolver el caso."
        confirmLabel="Ver DNI"
        pending={state.status === "pending"}
        error={state.status === "error" ? state.message : undefined}
        onConfirm={async () => {
          const result = await run(() => action(input), { refresh: false });
          if (result?.ok) setDni(result.data.dni);
          return Boolean(result?.ok);
        }}
      />
    </span>
  );
}
