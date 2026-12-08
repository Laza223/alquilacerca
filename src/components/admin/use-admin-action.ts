"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ActionResult } from "@/modules/auth/guards";

export type AdminActionState = {
  status: "idle" | "pending" | "done" | "error";
  message?: string;
  fieldErrors?: Record<string, string>;
};

const GENERIC_ERROR = "Algo salió mal y no se guardó nada. Probá de nuevo.";

/**
 * Corre una acción de admin y lleva su estado (pendiente, listo, error). Al terminar bien,
 * vuelve a pedir la pantalla para mostrar los datos nuevos.
 */
export function useAdminAction() {
  const router = useRouter();
  const [state, setState] = useState<AdminActionState>({ status: "idle" });

  async function run<T>(
    call: () => Promise<ActionResult<T>>,
    options: { successMessage?: string; refresh?: boolean } = {},
  ): Promise<ActionResult<T> | null> {
    setState({ status: "pending" });
    try {
      const result = await call();
      if (result.ok) {
        setState({ status: "done", message: options.successMessage });
        if (options.refresh !== false) router.refresh();
      } else {
        setState({ status: "error", message: result.message, fieldErrors: result.fieldErrors });
      }
      return result;
    } catch {
      setState({ status: "error", message: GENERIC_ERROR });
      return null;
    }
  }

  return { state, run, reset: () => setState({ status: "idle" }) };
}
