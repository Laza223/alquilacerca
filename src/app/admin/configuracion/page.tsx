import type { Metadata } from "next";
import { formatDateTime } from "@/components/admin/format";
import { SettingsBoard } from "@/components/admin/settings-board";
import { AdminPageHeader } from "@/components/admin/page-header";
import { getDb } from "@/db/client";
import { requireAdmin } from "@/modules/auth/session";
import { listSettings } from "@/modules/settings/admin";
import { updateSettingAction } from "./actions";

export const metadata: Metadata = { title: "Configuración" };

/** P-79 Configuración: los límites y umbrales del sitio, con su explicación y quién los cambió. */
export default async function SettingsPage() {
  await requireAdmin("/admin/configuracion");
  const groups = await listSettings(getDb());
  const unloaded = groups.flatMap((group) => group.items).filter((item) => !item.loaded).length;
  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Configuración"
        description="Los cambios rigen desde el próximo uso, sin esperar un deploy. Cada uno queda registrado con quién lo hizo."
      />
      {unloaded > 0 ? (
        <p role="status" className="rounded-xl bg-danger/10 px-4 py-3 text-danger">
          {unloaded === 1
            ? "Hay 1 configuración sin cargar: mientras falte, lo que depende de ella no funciona."
            : `Hay ${unloaded} configuraciones sin cargar: mientras falten, lo que depende de ellas no funciona.`}
        </p>
      ) : null}
      <SettingsBoard
        action={updateSettingAction}
        groups={groups.map((group) => ({
          ...group,
          items: group.items.map((item) => ({
            ...item,
            updatedAt: item.updatedAt ? item.updatedAt.toISOString() : null,
            updatedAtLabel: item.updatedAt ? formatDateTime(item.updatedAt) : null,
          })),
        }))}
      />
    </div>
  );
}
