/**
 * Decisiones de admin sobre un aviso o una cuenta (docs/plan/m6-admin.md, tareas 4, 5 y 11;
 * docs/designs/flujos.md, "10. Moderación"; moderacion-y-privacidad.md, "Sanciones").
 *
 * Cada decisión corre en una sola transacción que bloquea el aviso (o la cuenta), vuelve a
 * comprobar que quien la hace es admin y deja su entrada en `audit_log`. Los emails y la
 * invalidación de la caché van después de confirmar: si fallan, no deshacen nada.
 */
import { and, asc, eq, gte, inArray, isNull, ne } from "drizzle-orm";
import { createElement } from "react";
import type { Transaction } from "@/db/client";
import { blockedIdentities, listings, orders, reports, user, userProfiles } from "@/db/schema";
import {
  LISTING_REJECTED_SUBJECT,
  LISTING_REMOVED_SUBJECT,
  ListingRejectedEmail,
} from "@/emails/listing-rejected";
import { LISTING_HIDDEN_SUBJECT, ListingHiddenEmail } from "@/emails/listing-hidden";
import { ReviewApprovedEmail, reviewApprovedSubject } from "@/emails/review-approved";
import { fingerprint, type SecretKeys } from "@/lib/crypto";
import { formatDateLong } from "@/lib/dates";
import { normalizeEmail } from "@/lib/hash";
import { normalizeArPhone, PHONE_ERROR_MESSAGE } from "@/lib/phone";
import { recordAudit } from "@/modules/audit/log";
import { assertAdminActor, type AdminActor } from "@/modules/auth/guards";
import { createResumeToken, resumeUrl } from "@/modules/listings/drafts";
import { assertTransition, type ListingStatus } from "@/modules/listings/state";
import { DNI_ERROR_MESSAGE, normalizeDni } from "@/modules/listings/validation";
import { sendEmail } from "@/modules/notifications/send-email";
import { loadListingSummary } from "@/modules/payments/notify";
import { paymentHadNoListingEffect } from "@/modules/payments/payment-lock";
import { getSetting } from "@/modules/settings";
import type { AdminDeps } from "./deps";
import { REJECTION_REASON_LABELS, type RejectionReason } from "./labels";
import { isPublishedToCheck, MANUAL_REVIEW_FLAG } from "./queue";

export type DecisionFailureReason =
  | "not_found"
  | "not_pending"
  | "changed"
  | "owner_banned"
  | "not_allowed"
  | "is_admin"
  | "self"
  | "invalid";

export type DecisionFailure = { ok: false; reason: DecisionFailureReason; message: string };

const MESSAGES: Record<DecisionFailureReason, string> = {
  not_found: "No encontramos ese aviso o esa cuenta.",
  not_pending: "Este caso ya se resolvió. Volvé a abrirlo para ver cómo quedó.",
  changed: "El caso cambió mientras lo mirabas. Volvé a abrirlo antes de decidir.",
  owner_banned: "La cuenta del dueño está suspendida. Reactivala antes de aprobar, o dalo de baja.",
  not_allowed: "Esta acción no se puede hacer en el estado en que está.",
  is_admin: "No se puede suspender ni bloquear a una cuenta admin.",
  self: "No podés suspender tu propia cuenta.",
  invalid: "Revisá los datos.",
};

function failure(reason: DecisionFailureReason, message = MESSAGES[reason]): DecisionFailure {
  return { ok: false, reason, message };
}

/** Los emails nunca deshacen lo que ya se guardó. */
async function safely(label: string, run: () => Promise<unknown>) {
  try {
    await run();
  } catch (error) {
    console.error(`[admin] ${label}`, error);
  }
}

function invalidateAll(deps: AdminDeps, codes: readonly number[]) {
  for (const code of codes) {
    try {
      deps.invalidate(code);
    } catch (error) {
      console.error("[admin] no se pudo invalidar la caché del aviso", error);
    }
  }
}

type ListingRow = typeof listings.$inferSelect;

async function lockListing(tx: Transaction, listingId: string): Promise<ListingRow | null> {
  const [row] = await tx.select().from(listings).where(eq(listings.id, listingId)).for("update");
  return row ?? null;
}

async function ownerEmail(deps: AdminDeps, ownerId: string | null): Promise<string | null> {
  if (!ownerId) return null;
  const [row] = await deps.db.select({ email: user.email }).from(user).where(eq(user.id, ownerId));
  return row?.email ?? null;
}

// --- Aprobar ----------------------------------------------------------------------------------

export type ApproveInput = {
  listingId: string;
  /** Inicio de la revisión que admin vio al abrir el caso: si cambió, no se aprueba. */
  expectedReviewStartedAt: Date | null;
  /** Solo en casos por reportes: descartarlos (no tenían razón) o confirmarlos (ya se corrigió). */
  reportsOutcome?: "dismissed" | "upheld";
};

export type ApproveResult =
  | {
      ok: true;
      status: ListingStatus;
      expiresAt: Date | null;
      featuredUntil: Date | null;
      hiddenMs: number;
    }
  | DecisionFailure;

/**
 * Aprueba un caso de la cola.
 * - Si el aviso ya está publicado con alertas: solo se limpian. No cambia nada más ni se avisa.
 * - Si el aviso nunca se publicó: pasa a `pending_payment` y el dueño recibe el email con un enlace
 *   para publicarlo desde cualquier dispositivo.
 * - Si ya estaba publicado: vuelve a `active` y recupera el tiempo que estuvo oculto, en la
 *   vigencia y en el Destacado que tuviera corriendo.
 */
export async function approveReview(
  deps: AdminDeps,
  actor: AdminActor,
  input: ApproveInput,
  now: Date = new Date(),
): Promise<ApproveResult> {
  const outcome = await deps.db.transaction(async (tx) => {
    await assertAdminActor(tx, actor, deps.adminEmails);
    const listing = await lockListing(tx, input.listingId);
    if (!listing) return failure("not_found");
    const published = isPublishedToCheck(listing);
    if (listing.status !== "pending_review" && !published) return failure("not_pending");
    if (published && listing.deletedAt) return failure("not_pending");
    const current = published ? listing.updatedAt : listing.reviewStartedAt;
    const seen = input.expectedReviewStartedAt?.getTime() ?? null;
    if ((current?.getTime() ?? null) !== seen) return failure("changed");
    if (!listing.ownerId) return failure("not_allowed");
    const [owner] = await tx
      .select({ bannedAt: userProfiles.bannedAt })
      .from(userProfiles)
      .where(eq(userProfiles.userId, listing.ownerId));
    if (owner?.bannedAt) return failure("owner_banned");

    if (published) {
      await tx
        .update(listings)
        .set({ reviewFlags: null, reviewedBy: actor.id, reviewedAt: now, updatedAt: now })
        .where(eq(listings.id, listing.id));
      await recordAudit(tx, {
        actorId: actor.id,
        action: "listing_approved",
        entityType: "listing",
        entityId: listing.id,
        data: {
          code: listing.code,
          from: listing.status,
          to: listing.status,
          origin: listing.reviewOrigin,
        },
      });
      return {
        ok: true as const,
        listing,
        checkedOnly: true,
        to: listing.status,
        expiresAt: listing.expiresAt,
        featuredUntil: listing.featuredUntil,
        hiddenMs: 0,
      };
    }

    const startedAt = listing.reviewStartedAt ?? now;
    // Si mientras estaba oculto se devolvió un pago del aviso, no hay tiempo pagado que devolver
    // (D-137). Un pago que nunca lo tocó (un duplicado) no cuenta: devolverlo no le saca nada.
    const refunds = await tx
      .select({ paymentId: orders.mpPaymentId })
      .from(orders)
      .where(
        and(
          eq(orders.listingId, listing.id),
          eq(orders.status, "refunded"),
          gte(orders.refundedAt, startedAt),
        ),
      );
    let refunded = false;
    for (const { paymentId } of refunds) {
      if (!paymentId || !(await paymentHadNoListingEffect(tx, paymentId))) refunded = true;
    }
    // También en una revisión por edición del dueño (D-139): lo único que no recupera días es
    // un aviso con la plata devuelta.
    const compensate = !refunded;
    const hiddenMs = compensate ? Math.max(0, now.getTime() - startedAt.getTime()) : 0;
    /** Corre una fecha el tiempo oculto, si todavía no había pasado cuando se ocultó. */
    const shift = (date: Date | null) =>
      date && date > startedAt ? new Date(date.getTime() + hiddenMs) : date;

    const toPay = listing.publishedAt === null;
    const to: "pending_payment" | "active" = toPay ? "pending_payment" : "active";
    assertTransition("pending_review", to, "admin");
    const expiresAt = toPay ? listing.expiresAt : shift(listing.expiresAt);
    const featuredUntil = toPay ? listing.featuredUntil : shift(listing.featuredUntil);
    if (!toPay && !expiresAt) return failure("not_allowed");

    await tx
      .update(listings)
      .set({
        status: to,
        expiresAt,
        featuredUntil,
        reviewFlags: null,
        reviewedBy: actor.id,
        reviewedAt: now,
        updatedAt: now,
      })
      .where(eq(listings.id, listing.id));

    let reportsOutcome: "dismissed" | "upheld" | null = null;
    if (listing.reviewOrigin === "reports") {
      reportsOutcome = input.reportsOutcome ?? "dismissed";
      await tx
        .update(reports)
        .set({ status: reportsOutcome, resolvedBy: actor.id, resolvedAt: now, updatedAt: now })
        .where(and(eq(reports.listingId, listing.id), eq(reports.status, "open")));
    }

    await recordAudit(tx, {
      actorId: actor.id,
      action: "listing_approved",
      entityType: "listing",
      entityId: listing.id,
      data: {
        code: listing.code,
        from: "pending_review",
        to,
        origin: listing.reviewOrigin,
        reviewStartedAt: listing.reviewStartedAt?.toISOString() ?? null,
        hiddenMs,
        expiresAt: expiresAt?.toISOString() ?? null,
        featuredUntil: featuredUntil?.toISOString() ?? null,
        reportsOutcome,
      },
    });
    return {
      ok: true as const,
      listing,
      checkedOnly: false,
      to,
      expiresAt,
      featuredUntil,
      hiddenMs,
    };
  });
  if (!outcome.ok) return outcome;
  if (outcome.checkedOnly) {
    return {
      ok: true,
      status: outcome.to,
      expiresAt: outcome.expiresAt,
      featuredUntil: outcome.featuredUntil,
      hiddenMs: 0,
    };
  }

  const { listing } = outcome;
  if (outcome.to === "active") invalidateAll(deps, [listing.code]);
  await safely("no se pudo mandar review_approved", async () => {
    const to = await ownerEmail(deps, listing.ownerId);
    if (!to) return;
    const title = listing.title ?? "Tu publicación";
    if (outcome.to === "pending_payment") {
      const token = await createResumeToken(deps.db, listing.id, now);
      await sendEmail(deps.db, deps.transport, {
        template: "review_approved",
        to,
        subject: reviewApprovedSubject("can_pay"),
        react: createElement(ReviewApprovedEmail, {
          siteUrl: deps.siteUrl,
          title,
          code: listing.code,
          kind: "can_pay",
          continueUrl: resumeUrl(deps.siteUrl, token),
        }),
        entityId: listing.id,
      });
      return;
    }
    // Sin vigencia (una devolución la cortó durante la revisión) el aviso no se ve: no se le dice
    // que volvió a publicarse.
    if (outcome.expiresAt && outcome.expiresAt <= now) return;
    const summary = await loadListingSummary(deps.db, listing.id);
    await sendEmail(deps.db, deps.transport, {
      template: "review_approved",
      to,
      subject: reviewApprovedSubject("republished"),
      react: createElement(ReviewApprovedEmail, {
        siteUrl: deps.siteUrl,
        title,
        code: listing.code,
        kind: "republished",
        expiresOn: outcome.expiresAt
          ? formatDateLong(outcome.expiresAt, { withYear: true })
          : undefined,
        listingUrl: summary ? `${deps.siteUrl.replace(/\/$/, "")}${summary.path}` : undefined,
      }),
      entityId: listing.id,
    });
  });

  return {
    ok: true,
    status: outcome.to,
    expiresAt: outcome.expiresAt,
    featuredUntil: outcome.featuredUntil,
    hiddenMs: outcome.hiddenMs,
  };
}

// --- Rechazar o dar de baja ---------------------------------------------------------------------

/** Estados de los que "dar de baja sus otros avisos" saca a un aviso. */
const OTHER_LISTING_STATUSES = [
  "active",
  "paused",
  "rented",
  "expired",
  "pending_review",
  "pending_payment",
] as const satisfies readonly ListingStatus[];

export type RejectInput = {
  listingId: string;
  reason: RejectionReason;
  /** Nota interna: la ve solo admin. */
  note?: string | null;
  /** Mensaje para el dueño, que va en el email junto con el motivo. */
  ownerMessage?: string | null;
  /** Baja completa (inmobiliaria, estafa): suspender, bloquear y dar de baja lo demás. */
  full?: {
    suspend: boolean;
    blockPhone: boolean;
    blockDni: boolean;
    rejectOtherListings: boolean;
  } | null;
};

export type RejectResult =
  | {
      ok: true;
      rejectedCodes: number[];
      suspended: boolean;
      blocked: ("phone" | "dni")[];
    }
  | DecisionFailure;

type Rejected = Pick<ListingRow, "id" | "code" | "title" | "ownerId" | "publishedAt">;

/** Pasa un aviso ya bloqueado a `rejected` y confirma sus reportes abiertos. */
async function rejectLocked(
  tx: Transaction,
  actor: AdminActor,
  listing: ListingRow,
  input: {
    reason: RejectionReason;
    note: string | null;
    ownerMessage: string | null;
    cause: string;
  },
  now: Date,
): Promise<Rejected> {
  assertTransition(listing.status, "rejected", "admin");
  await tx
    .update(listings)
    .set({
      status: "rejected",
      rejectionReason: input.reason,
      rejectionNote: input.note,
      reviewFlags: null,
      reviewedBy: actor.id,
      reviewedAt: now,
      updatedAt: now,
    })
    .where(eq(listings.id, listing.id));
  // La orden pendiente, si la hay, no se cancela: la conciliación solo mira órdenes pendientes, y si
  // alguien paga igual, `applyPayment` la deja paga sin publicar y avisa a admin para devolver (ver
  // docs/designs/pagos.md).
  await tx
    .update(reports)
    .set({ status: "upheld", resolvedBy: actor.id, resolvedAt: now, updatedAt: now })
    .where(and(eq(reports.listingId, listing.id), eq(reports.status, "open")));
  await recordAudit(tx, {
    actorId: actor.id,
    action: "listing_rejected",
    entityType: "listing",
    entityId: listing.id,
    data: {
      code: listing.code,
      from: listing.status,
      to: "rejected",
      reason: input.reason,
      note: input.note,
      ownerMessage: input.ownerMessage,
      origin: listing.reviewOrigin,
      cause: input.cause,
    },
  });
  return listing;
}

async function lockOtherListings(
  tx: Transaction,
  ownerId: string,
  exceptId: string | null,
): Promise<ListingRow[]> {
  return tx
    .select()
    .from(listings)
    .where(
      and(
        eq(listings.ownerId, ownerId),
        exceptId ? ne(listings.id, exceptId) : undefined,
        inArray(listings.status, [...OTHER_LISTING_STATUSES]),
        isNull(listings.deletedAt),
      ),
    )
    .orderBy(asc(listings.id))
    .for("update");
}

type ProfileRow = typeof userProfiles.$inferSelect;

async function lockProfile(tx: Transaction, userId: string): Promise<ProfileRow | null> {
  const [row] = await tx
    .select()
    .from(userProfiles)
    .where(eq(userProfiles.userId, userId))
    .for("update");
  return row ?? null;
}

async function suspendLocked(
  tx: Transaction,
  actor: AdminActor,
  profile: ProfileRow,
  reason: string,
  now: Date,
): Promise<boolean> {
  if (profile.bannedAt) return false;
  await tx
    .update(userProfiles)
    .set({ bannedAt: now, banReason: reason, updatedAt: now })
    .where(eq(userProfiles.userId, profile.userId));
  await recordAudit(tx, {
    actorId: actor.id,
    action: "user_suspended",
    entityType: "user",
    entityId: profile.userId,
    data: { reason },
  });
  return true;
}

/** Inserta un bloqueo. Repetirlo no duplica nada (único por tipo y valor). */
async function insertBlock(
  tx: Transaction,
  actor: AdminActor,
  block: { kind: "phone" | "dni" | "email"; value: string; reason: string; userId?: string | null },
): Promise<boolean> {
  const [row] = await tx
    .insert(blockedIdentities)
    .values({ kind: block.kind, value: block.value, reason: block.reason, createdBy: actor.id })
    .onConflictDoNothing()
    .returning({ id: blockedIdentities.id });
  if (!row) return false;
  await recordAudit(tx, {
    actorId: actor.id,
    action: "identity_blocked",
    entityType: "blocked_identity",
    entityId: row.id,
    data: {
      kind: block.kind,
      // El DNI se guarda solo como huella: en el registro tampoco va el número.
      value: block.kind === "dni" ? "(huella del DNI)" : block.value,
      reason: block.reason,
      userId: block.userId ?? null,
    },
  });
  return true;
}

async function sendRejectionEmails(
  deps: AdminDeps,
  rejected: readonly Rejected[],
  reason: RejectionReason,
  ownerMessage: string | null,
) {
  for (const listing of rejected) {
    await safely("no se pudo mandar listing_rejected", async () => {
      const to = await ownerEmail(deps, listing.ownerId);
      if (!to) return;
      const neverPaid = listing.publishedAt === null;
      await sendEmail(deps.db, deps.transport, {
        template: "listing_rejected",
        to,
        subject: neverPaid ? LISTING_REJECTED_SUBJECT : LISTING_REMOVED_SUBJECT,
        react: createElement(ListingRejectedEmail, {
          siteUrl: deps.siteUrl,
          title: listing.title ?? "Tu publicación",
          code: listing.code,
          reason,
          message: ownerMessage,
          neverPaid,
        }),
        entityId: listing.id,
      });
    });
  }
}

/**
 * Rechaza un aviso en revisión o da de baja uno publicado. Con `full`, en el mismo paso suspende
 * la cuenta, bloquea el teléfono y el DNI (su huella) y da de baja los otros avisos del dueño.
 * Un borrador no se rechaza: todavía no se envió.
 */
export async function rejectListing(
  deps: AdminDeps,
  actor: AdminActor,
  input: RejectInput,
  now: Date = new Date(),
): Promise<RejectResult> {
  const note = input.note?.trim() || null;
  const ownerMessage = input.ownerMessage?.trim() || null;
  const outcome = await deps.db.transaction(async (tx) => {
    await assertAdminActor(tx, actor, deps.adminEmails);
    const listing = await lockListing(tx, input.listingId);
    if (!listing) return failure("not_found");
    if (listing.status === "rejected")
      return failure("not_pending", "Este aviso ya está dado de baja.");
    if (listing.status === "draft") {
      return failure("not_allowed", "Un borrador todavía no se envió: no hay nada que rechazar.");
    }

    const full = input.full ?? null;
    const anyFull =
      full && (full.suspend || full.blockPhone || full.blockDni || full.rejectOtherListings);
    let profile: ProfileRow | null = null;
    if (anyFull) {
      if (!listing.ownerId) return failure("not_allowed");
      if (listing.ownerId === actor.id) return failure("self");
      profile = await lockProfile(tx, listing.ownerId);
      if (profile?.role === "admin") return failure("is_admin");
    }

    const cause = `Baja del aviso ${listing.code}: ${REJECTION_REASON_LABELS[input.reason]}`;
    const rejected = [
      await rejectLocked(
        tx,
        actor,
        listing,
        { reason: input.reason, note, ownerMessage, cause: "decision" },
        now,
      ),
    ];
    if (full?.rejectOtherListings && listing.ownerId) {
      for (const other of await lockOtherListings(tx, listing.ownerId, listing.id)) {
        rejected.push(
          await rejectLocked(
            tx,
            actor,
            other,
            { reason: input.reason, note, ownerMessage, cause },
            now,
          ),
        );
      }
    }

    let suspended = false;
    const blocked: ("phone" | "dni")[] = [];
    if (profile) {
      if (full?.suspend) suspended = await suspendLocked(tx, actor, profile, cause, now);
      if (full?.blockPhone && profile.whatsappE164) {
        await insertBlock(tx, actor, {
          kind: "phone",
          value: profile.whatsappE164,
          reason: cause,
          userId: profile.userId,
        });
        blocked.push("phone");
      }
      if (full?.blockDni && profile.dniHash) {
        await insertBlock(tx, actor, {
          kind: "dni",
          value: profile.dniHash,
          reason: cause,
          userId: profile.userId,
        });
        blocked.push("dni");
      }
    }
    return { ok: true as const, rejected, suspended, blocked };
  });
  if (!outcome.ok) return outcome;

  invalidateAll(
    deps,
    outcome.rejected.map((listing) => listing.code),
  );
  await sendRejectionEmails(deps, outcome.rejected, input.reason, ownerMessage);
  return {
    ok: true,
    rejectedCodes: outcome.rejected.map((listing) => listing.code),
    suspended: outcome.suspended,
    blocked: outcome.blocked,
  };
}

// --- Ocultar y revisar --------------------------------------------------------------------------

export type HoldResult = { ok: true; reviewStartedAt: Date } | DecisionFailure;

/**
 * "Pausar" desde admin (P-75): saca del catálogo un aviso publicado y lo manda a la cola, con el
 * motivo que escribe admin. El dueño no lo puede reactivar por su cuenta; si admin lo aprueba,
 * recupera el tiempo que estuvo oculto. Es la pausa que decidió Lazar (decisiones D-12x).
 */
export async function holdListingForReview(
  deps: AdminDeps,
  actor: AdminActor,
  input: { listingId: string; note: string },
  now: Date = new Date(),
): Promise<HoldResult> {
  const note = input.note.trim();
  if (!note) return failure("invalid", "Escribí por qué lo mandás a revisión.");
  const outcome = await deps.db.transaction(async (tx) => {
    await assertAdminActor(tx, actor, deps.adminEmails);
    const listing = await lockListing(tx, input.listingId);
    if (!listing) return failure("not_found");
    const visible =
      listing.status === "active" &&
      listing.deletedAt === null &&
      listing.expiresAt !== null &&
      listing.expiresAt > now;
    if (!visible) {
      return failure("not_allowed", "Solo se puede ocultar un aviso publicado y vigente.");
    }
    assertTransition("active", "pending_review", "admin");
    await tx
      .update(listings)
      .set({
        status: "pending_review",
        reviewOrigin: null,
        reviewStartedAt: now,
        reviewFlags: [{ code: MANUAL_REVIEW_FLAG, detail: { note } }],
        updatedAt: now,
      })
      .where(eq(listings.id, listing.id));
    await recordAudit(tx, {
      actorId: actor.id,
      action: "listing_held",
      entityType: "listing",
      entityId: listing.id,
      data: { code: listing.code, from: "active", to: "pending_review", note },
    });
    return { ok: true as const, listing };
  });
  if (!outcome.ok) return outcome;

  invalidateAll(deps, [outcome.listing.code]);
  await safely("no se pudo mandar listing_hidden", async () => {
    const to = await ownerEmail(deps, outcome.listing.ownerId);
    if (!to) return;
    const targetHours = await getSetting("review_target_hours", deps.db);
    await sendEmail(deps.db, deps.transport, {
      template: "listing_hidden",
      to,
      subject: LISTING_HIDDEN_SUBJECT,
      react: createElement(ListingHiddenEmail, {
        siteUrl: deps.siteUrl,
        title: outcome.listing.title ?? "Tu publicación",
        code: outcome.listing.code,
        targetHours,
        reason: "manual",
      }),
      entityId: outcome.listing.id,
    });
  });
  return { ok: true, reviewStartedAt: now };
}

// --- Cuentas ------------------------------------------------------------------------------------

export type SuspendInput = {
  userId: string;
  reason: string;
  /** Dar de baja también sus avisos publicados, pausados, alquilados o en curso. */
  rejectListings: boolean;
  rejectionReason: RejectionReason;
};

export type SuspendResult = { ok: true; rejectedCodes: number[] } | DecisionFailure;

/**
 * Suspende una cuenta: no puede publicar, pagar, contactar ni reportar (corte total, decidido por
 * Lazar). Opcionalmente da de baja sus avisos en el mismo paso.
 */
export async function suspendUser(
  deps: AdminDeps,
  actor: AdminActor,
  input: SuspendInput,
  now: Date = new Date(),
): Promise<SuspendResult> {
  const reason = input.reason.trim();
  if (!reason) return failure("invalid", "Escribí el motivo de la suspensión.");
  const outcome = await deps.db.transaction(async (tx) => {
    await assertAdminActor(tx, actor, deps.adminEmails);
    if (input.userId === actor.id) return failure("self");
    const [account] = await tx.select({ id: user.id }).from(user).where(eq(user.id, input.userId));
    if (!account) return failure("not_found");
    // Toda cuenta tiene perfil desde su creación; por las dudas se crea si falta.
    await tx.insert(userProfiles).values({ userId: input.userId }).onConflictDoNothing();
    const profile = await lockProfile(tx, input.userId);
    if (!profile) return failure("not_found");
    if (profile.role === "admin") return failure("is_admin");
    if (profile.bannedAt) return failure("not_allowed", "La cuenta ya está suspendida.");

    const rejected: Rejected[] = [];
    if (input.rejectListings) {
      for (const listing of await lockOtherListings(tx, input.userId, null)) {
        rejected.push(
          await rejectLocked(
            tx,
            actor,
            listing,
            {
              reason: input.rejectionReason,
              note: reason,
              ownerMessage: null,
              cause: "suspension",
            },
            now,
          ),
        );
      }
    }
    await suspendLocked(tx, actor, profile, reason, now);
    return { ok: true as const, rejected };
  });
  if (!outcome.ok) return outcome;
  invalidateAll(
    deps,
    outcome.rejected.map((listing) => listing.code),
  );
  await sendRejectionEmails(deps, outcome.rejected, input.rejectionReason, null);
  return { ok: true, rejectedCodes: outcome.rejected.map((listing) => listing.code) };
}

/** Reactiva una cuenta suspendida. No devuelve los avisos dados de baja. */
export async function reactivateUser(
  deps: AdminDeps,
  actor: AdminActor,
  input: { userId: string },
  now: Date = new Date(),
): Promise<{ ok: true } | DecisionFailure> {
  return deps.db.transaction(async (tx) => {
    await assertAdminActor(tx, actor, deps.adminEmails);
    const profile = await lockProfile(tx, input.userId);
    if (!profile) return failure("not_found");
    if (!profile.bannedAt) return failure("not_allowed", "La cuenta no está suspendida.");
    await tx
      .update(userProfiles)
      .set({ bannedAt: null, banReason: null, updatedAt: now })
      .where(eq(userProfiles.userId, input.userId));
    await recordAudit(tx, {
      actorId: actor.id,
      action: "user_reactivated",
      entityType: "user",
      entityId: input.userId,
      data: { previousReason: profile.banReason },
    });
    return { ok: true as const };
  });
}

// --- Bloqueos -----------------------------------------------------------------------------------

export type BlockInput =
  | { source: "value"; kind: "phone" | "dni" | "email"; value: string; reason: string }
  | { source: "user"; kind: "phone" | "dni" | "email"; userId: string; reason: string };

export type BlockResult = { ok: true; created: boolean } | DecisionFailure;

/**
 * Bloquea un teléfono, un DNI o un email: un aviso nuevo con alguno de esos datos va a revisión
 * (control `blocked_identity`). El DNI se guarda solo como huella. Se puede bloquear escribiendo
 * el dato o tomándolo de una cuenta (sin que admin tenga que ver el DNI).
 */
export async function blockIdentity(
  deps: AdminDeps,
  actor: AdminActor,
  input: BlockInput,
  keys: SecretKeys,
): Promise<BlockResult> {
  const reason = input.reason.trim();
  if (!reason) return failure("invalid", "Escribí el motivo del bloqueo.");
  return deps.db.transaction(async (tx) => {
    await assertAdminActor(tx, actor, deps.adminEmails);
    let value: string | null = null;
    let userId: string | null = null;
    if (input.source === "user") {
      userId = input.userId;
      const [row] = await tx
        .select({
          email: user.email,
          phone: userProfiles.whatsappE164,
          dniHash: userProfiles.dniHash,
          role: userProfiles.role,
        })
        .from(user)
        .leftJoin(userProfiles, eq(userProfiles.userId, user.id))
        .where(eq(user.id, input.userId));
      if (!row) return failure("not_found");
      if (row.role === "admin") return failure("is_admin");
      value =
        input.kind === "email"
          ? normalizeEmail(row.email)
          : input.kind === "phone"
            ? row.phone
            : row.dniHash;
      if (!value) return failure("invalid", "Esa cuenta no tiene cargado ese dato.");
    } else if (input.kind === "phone") {
      const phone = normalizeArPhone(input.value);
      if (!phone.ok) return failure("invalid", PHONE_ERROR_MESSAGE);
      value = phone.e164;
    } else if (input.kind === "email") {
      value = normalizeEmail(input.value);
      if (!value.includes("@")) return failure("invalid", "Revisá el email.");
    } else {
      const dni = normalizeDni(input.value);
      if (!dni) return failure("invalid", DNI_ERROR_MESSAGE);
      value = fingerprint(dni, keys);
    }
    const created = await insertBlock(tx, actor, { kind: input.kind, value, reason, userId });
    return { ok: true as const, created };
  });
}

export async function unblockIdentity(
  deps: AdminDeps,
  actor: AdminActor,
  input: { id: string },
): Promise<{ ok: true } | DecisionFailure> {
  return deps.db.transaction(async (tx) => {
    await assertAdminActor(tx, actor, deps.adminEmails);
    const [row] = await tx
      .delete(blockedIdentities)
      .where(eq(blockedIdentities.id, input.id))
      .returning();
    if (!row) return failure("not_found");
    await recordAudit(tx, {
      actorId: actor.id,
      action: "identity_unblocked",
      entityType: "blocked_identity",
      entityId: row.id,
      data: {
        kind: row.kind,
        value: row.kind === "dni" ? "(huella del DNI)" : row.value,
        reason: row.reason,
      },
    });
    return { ok: true as const };
  });
}
