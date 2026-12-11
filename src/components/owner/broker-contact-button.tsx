"use client";

import { ShieldAlert } from "lucide-react";
import { useState } from "react";
import { reportBrokerContactAction } from "@/app/mi-cuenta/avisos/actions";
import { Button } from "@/components/ui/button";

/**
 * "Me contactó una inmobiliaria" (P-51): queda registrado con los contactos recientes del aviso y
 * le avisa a admin, que puede suspender la cuenta.
 */
export function BrokerContactButton({ listingId }: { listingId: string }) {
  const [state, setState] = useState<"idle" | "pending" | "done" | "error">("idle");

  async function report() {
    setState("pending");
    const result = await reportBrokerContactAction(listingId).catch(() => ({ ok: false }));
    setState(result.ok ? "done" : "error");
  }

  if (state === "done") {
    return (
      <p role="status" className="type-small text-text">
        Gracias por avisarnos. Vamos a revisar quién te escribió.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-1">
      <Button
        type="button"
        variant="text"
        size="md"
        className="-ml-2 w-fit"
        onClick={report}
        disabled={state === "pending"}
        aria-busy={state === "pending" || undefined}
      >
        <ShieldAlert aria-hidden />
        Me contactó una inmobiliaria
      </Button>
      {state === "error" ? (
        <p role="alert" className="type-small text-danger">
          No pudimos registrarlo. Probá de nuevo.
        </p>
      ) : null}
    </div>
  );
}
