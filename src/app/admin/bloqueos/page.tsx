import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton } from "@/components/admin/action-button";
import { formatDateTime } from "@/components/admin/format";
import { BlockValueForm } from "@/components/admin/moderation-forms";
import { AdminEmpty, AdminPageHeader } from "@/components/admin/page-header";
import { getDb } from "@/db/client";
import { requireAdmin } from "@/modules/auth/session";
import { IDENTITY_KIND_LABELS } from "@/modules/moderation/labels";
import { listBlockedIdentities } from "@/modules/moderation/users";
import { blockValueAction, unblockAction } from "./actions";

export const metadata: Metadata = { title: "Bloqueos" };

/** P-76 Teléfonos, DNI y emails bloqueados. */
export default async function AdminBlocksPage() {
  await requireAdmin("/admin/bloqueos");
  const rows = await listBlockedIdentities(getDb());
  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader
        title="Bloqueos"
        description="Un aviso nuevo con alguno de estos datos va a revisión antes de publicarse, sea de la cuenta que sea."
        actions={<BlockValueForm action={blockValueAction} />}
      />
      {rows.length === 0 ? (
        <AdminEmpty title="No hay datos bloqueados" />
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((row) => (
            <li key={row.id} className="flex flex-col gap-2 rounded-xl border border-border p-4">
              <p className="font-semibold text-text">
                {IDENTITY_KIND_LABELS[row.kind]}: <span className="font-normal">{row.display}</span>
              </p>
              <p className="type-small text-text-muted">
                {formatDateTime(row.createdAt)}
                {row.createdBy ? ` · ${row.createdBy}` : ""}
                {row.reason ? ` · ${row.reason}` : ""}
              </p>
              {row.accounts.length ? (
                <p className="type-small text-text">
                  Cuentas con este dato:{" "}
                  {row.accounts.map((account, index) => (
                    <span key={account.id}>
                      {index > 0 ? ", " : ""}
                      <Link
                        href={`/admin/usuarios/${account.id}`}
                        className="text-primary underline"
                      >
                        {account.email}
                      </Link>
                    </span>
                  ))}
                </p>
              ) : null}
              <div>
                <ActionButton
                  action={unblockAction}
                  input={{ id: row.id }}
                  label="Desbloquear"
                  confirmTitle="¿Sacar el bloqueo?"
                  confirmDescription="Los avisos nuevos con este dato dejan de ir a revisión por este motivo."
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
