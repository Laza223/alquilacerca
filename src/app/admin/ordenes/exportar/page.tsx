import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { dayKey } from "@/lib/dates";
import { requireAdmin } from "@/modules/auth/session";

export const metadata: Metadata = { title: "Exportar órdenes" };

const fieldClass =
  "h-11 w-full rounded-lg border border-border bg-surface px-3 text-base text-text outline-none focus-visible:border-primary focus-visible:bg-bg focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-primary";

/**
 * P-77 Exportar para facturar. El formulario va por `POST` a `./csv`: la planilla trae los DNI
 * descifrados y cada descarga queda registrada.
 */
export default async function ExportOrdersPage() {
  await requireAdmin("/admin/ordenes/exportar");
  const today = dayKey(new Date());
  const monthStart = `${today.slice(0, 8)}01`;
  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader
        title="Exportar órdenes"
        back={{ href: "/admin/ordenes", label: "Volver a órdenes" }}
        description="Planilla con las órdenes cobradas en esas fechas: fecha de pago, monto, tipo, nombre, apellido y DNI del pagador. Se abre con Excel. Cada descarga queda registrada."
      />
      <form
        method="post"
        action="/admin/ordenes/exportar/csv"
        className="flex max-w-form flex-col gap-4 rounded-xl border border-border p-4"
      >
        <label className="flex flex-col gap-1">
          <span className="font-medium text-text">Pagadas desde</span>
          <input
            type="date"
            name="desde"
            required
            defaultValue={monthStart}
            className={fieldClass}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-medium text-text">Pagadas hasta</span>
          <input type="date" name="hasta" required defaultValue={today} className={fieldClass} />
        </label>
        <label className="flex min-h-11 items-center gap-3 text-text">
          <input type="checkbox" name="sinFacturar" value="1" className="size-5 accent-primary" />
          Solo las que falta facturar
        </label>
        <Button type="submit" variant="primary" size="lg">
          Descargar planilla
        </Button>
      </form>
    </div>
  );
}
