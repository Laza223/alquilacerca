import type { Metadata } from "next";
import Link from "next/link";
import { formatAge } from "@/components/admin/format";
import { AdminEmpty, AdminPageHeader } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badge";
import { getDb } from "@/db/client";
import { requireAdmin } from "@/modules/auth/session";
import { reviewOriginLabel } from "@/modules/moderation/labels";
import { listReviewQueue } from "@/modules/moderation/queue";

export const metadata: Metadata = { title: "Revisión" };

/** P-71 Cola de revisión: los casos más viejos primero. */
export default async function ReviewQueuePage() {
  await requireAdmin("/admin/revision");
  const queue = await listReviewQueue(getDb());
  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader
        title="Revisión"
        description={
          queue.items.length === 0
            ? undefined
            : `${queue.items.length} ${queue.items.length === 1 ? "caso" : "casos"} en la cola. El objetivo es resolver cada uno en ${queue.targetHours} horas.`
        }
      />
      {queue.overdue > 0 ? (
        <p role="status" className="rounded-xl bg-danger/10 px-4 py-3 text-danger">
          {queue.overdue === 1 ? "Hay 1 caso demorado." : `Hay ${queue.overdue} casos demorados.`}
        </p>
      ) : null}
      {queue.items.length === 0 ? (
        <AdminEmpty
          title="No hay casos para revisar"
          description="Cuando llegue uno, aparece acá."
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {queue.items.map((item) => (
            <li key={item.listingId}>
              <Link
                href={`/admin/revision/${item.code}`}
                className="flex flex-col gap-2 rounded-xl border border-border p-4 hover:bg-surface"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="neutral">
                    {item.published ? "Ya publicada" : reviewOriginLabel(item.origin)}
                  </Badge>
                  {item.overdue ? <Badge variant="removed">Demorado</Badge> : null}
                  <span className="type-small text-text-muted tabular-nums">
                    Hace {formatAge(item.ageHours)} · #{item.code}
                  </span>
                </div>
                <p className="font-semibold text-text">{item.title}</p>
                <p className="type-small text-text-muted">
                  {[item.locality, item.ownerEmail].filter(Boolean).join(" · ")}
                </p>
                {item.reasons.length ? (
                  <ul className="flex flex-col gap-0.5 type-small text-text">
                    {item.reasons.map((reason) => (
                      <li key={reason}>• {reason}</li>
                    ))}
                  </ul>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
