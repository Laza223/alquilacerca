"use client";

import { Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { deleteAlertAction, setAlertActiveAction } from "@/app/mi-cuenta/actions";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { ALERT_FREQUENCY_LABELS, type AlertFrequency } from "@/modules/alerts/describe";

export type AlertRowData = {
  id: string;
  isActive: boolean;
  frequency: AlertFrequency;
  description: string[];
  url: string;
};

/** Una alerta en P-42: filtros en palabras, frecuencia, interruptor para pausarla y borrar. */
export function AlertRow({ alert }: { alert: AlertRowData }) {
  const router = useRouter();
  const id = useId();
  const [active, setActive] = useState(alert.isActive);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <article
      className="flex flex-col gap-3 rounded-xl border border-border p-4"
      data-testid="alert-row"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <Link href={alert.url} className="type-body font-medium text-text hover:text-primary">
            {alert.description.join(" · ")}
          </Link>
          <p className="type-small text-text-muted">{ALERT_FREQUENCY_LABELS[alert.frequency]}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <label htmlFor={`${id}-active`} className="type-small text-text-muted">
            {active ? "Activa" : "Pausada"}
          </label>
          <Switch
            id={`${id}-active`}
            checked={active}
            disabled={pending}
            aria-label={active ? "Pausar alerta" : "Reactivar alerta"}
            onCheckedChange={async (checked) => {
              setPending(true);
              setError(null);
              setActive(checked);
              const ok = await setAlertActiveAction(alert.id, checked);
              if (!ok) {
                setActive(!checked);
                setError("No pudimos guardar el cambio. Probá de nuevo.");
              }
              setPending(false);
            }}
          />
        </div>
      </div>
      {error ? (
        <p role="alert" className="type-small text-danger">
          {error}
        </p>
      ) : null}
      <div>
        <Button
          variant="danger"
          size="md"
          disabled={pending}
          onClick={async () => {
            setPending(true);
            const ok = await deleteAlertAction(alert.id);
            if (ok) router.refresh();
            else {
              setError("No pudimos borrar la alerta. Probá de nuevo.");
              setPending(false);
            }
          }}
        >
          <Trash2 aria-hidden />
          Borrar
        </Button>
      </div>
    </article>
  );
}
