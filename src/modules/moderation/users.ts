/**
 * Usuarios y bloqueos desde admin (P-76; docs/plan/m6-admin.md, tarea 11).
 *
 * Nada de esto descifra un DNI: se muestra si está cargado y, para verlo, admin usa la acción
 * de `identity.ts`, que queda registrada.
 */
import { and, count, desc, eq, ilike, inArray, isNotNull, or, sql, type SQL } from "drizzle-orm";
import type { Database } from "@/db/client";
import {
  auditLog,
  blockedIdentities,
  leads,
  listings,
  localities,
  user,
  userProfiles,
} from "@/db/schema";
import { containsPattern } from "@/lib/like";
import { CONTACT_ANOMALY_ACTION } from "@/modules/leads/limits";
import type { ListingStatus } from "@/modules/listings/state";
import { ADMIN_PAGE_SIZE, countListingsByOwner } from "./listings-admin";
import { loadOwnerSummary, type OwnerSummary } from "./queue";

export const USER_FILTERS = ["banned", "admins"] as const;
export type UserFilter = (typeof USER_FILTERS)[number];

export type AdminUserRow = {
  id: string;
  email: string;
  name: string | null;
  whatsapp: string | null;
  banned: boolean;
  isAdmin: boolean;
  createdAt: Date;
  listings: number;
};

function userSearch(q: string | undefined): SQL | undefined {
  const text = q?.trim();
  if (!text) return undefined;
  const pattern = containsPattern(text);
  const digits = text.replace(/\D/g, "");
  return or(
    ilike(user.email, pattern),
    ilike(user.name, pattern),
    ilike(userProfiles.firstName, pattern),
    ilike(userProfiles.lastName, pattern),
    // Un teléfono se busca por sus últimos dígitos, escriba como lo escriba.
    digits.length >= 6 ? ilike(userProfiles.whatsappE164, containsPattern(digits)) : undefined,
  );
}

export async function searchUsers(
  db: Database,
  filters: { q?: string; filter?: UserFilter; page: number },
): Promise<{ rows: AdminUserRow[]; total: number; totalPages: number }> {
  const where = and(
    userSearch(filters.q),
    filters.filter === "banned" ? isNotNull(userProfiles.bannedAt) : undefined,
    filters.filter === "admins" ? eq(userProfiles.role, "admin") : undefined,
  );
  const page = Math.max(1, filters.page);
  const [rows, [total]] = await Promise.all([
    db
      .select({
        id: user.id,
        email: user.email,
        firstName: userProfiles.firstName,
        lastName: userProfiles.lastName,
        whatsapp: userProfiles.whatsappE164,
        bannedAt: userProfiles.bannedAt,
        role: userProfiles.role,
        createdAt: user.createdAt,
      })
      .from(user)
      .leftJoin(userProfiles, eq(userProfiles.userId, user.id))
      .where(where)
      .orderBy(desc(user.createdAt))
      .limit(ADMIN_PAGE_SIZE)
      .offset((page - 1) * ADMIN_PAGE_SIZE),
    db
      .select({ value: count() })
      .from(user)
      .leftJoin(userProfiles, eq(userProfiles.userId, user.id))
      .where(where),
  ]);
  const listingCounts = await countListingsByOwner(
    db,
    rows.map((row) => row.id),
  );
  const totalRows = total?.value ?? 0;
  return {
    rows: rows.map((row) => ({
      id: row.id,
      email: row.email,
      name: [row.firstName, row.lastName].filter(Boolean).join(" ") || null,
      whatsapp: row.whatsapp,
      banned: row.bannedAt !== null,
      isAdmin: row.role === "admin",
      createdAt: row.createdAt,
      listings: listingCounts.get(row.id) ?? 0,
    })),
    total: totalRows,
    totalPages: Math.max(1, Math.ceil(totalRows / ADMIN_PAGE_SIZE)),
  };
}

export function parseUserFilter(raw: string | undefined): UserFilter | undefined {
  return USER_FILTERS.find((filter) => filter === raw);
}

export type AdminUserDetail = {
  owner: OwnerSummary;
  listings: {
    id: string;
    code: number;
    title: string;
    status: ListingStatus;
    locality: string | null;
    createdAt: Date;
  }[];
  contacts: {
    code: number;
    title: string;
    firstContactAt: Date;
    lastContactAt: Date;
    contactCount: number;
  }[];
  anomalies: { at: Date; contactsLast24h: number | null }[];
  history: { at: Date; action: string; actor: string | null; detail: string | null }[];
};

const USER_AUDIT_ACTIONS = ["user_suspended", "user_reactivated", "dni_viewed"] as const;

const USER_AUDIT_LABELS: Record<(typeof USER_AUDIT_ACTIONS)[number], string> = {
  user_suspended: "Cuenta suspendida",
  user_reactivated: "Cuenta reactivada",
  dni_viewed: "Un admin vio su DNI",
};

const RECENT_CONTACTS = 20;

/** Ficha de una cuenta: datos, avisos, contactos recientes, marcas de abuso e historial. */
export async function getAdminUser(db: Database, userId: string): Promise<AdminUserDetail | null> {
  const owner = await loadOwnerSummary(db, userId);
  if (!owner) return null;
  const [ownListings, contacts, anomalies, history] = await Promise.all([
    db
      .select({
        id: listings.id,
        code: listings.code,
        title: listings.title,
        status: listings.status,
        locality: localities.name,
        createdAt: listings.createdAt,
      })
      .from(listings)
      .leftJoin(localities, eq(localities.id, listings.localityId))
      .where(eq(listings.ownerId, userId))
      .orderBy(desc(listings.createdAt))
      .limit(50),
    db
      .select({
        code: listings.code,
        title: listings.title,
        firstContactAt: leads.firstContactAt,
        lastContactAt: leads.lastContactAt,
        contactCount: leads.contactCount,
      })
      .from(leads)
      .innerJoin(listings, eq(listings.id, leads.listingId))
      .where(eq(leads.userId, userId))
      .orderBy(desc(leads.lastContactAt))
      .limit(RECENT_CONTACTS),
    db
      .select({ at: auditLog.createdAt, data: auditLog.data })
      .from(auditLog)
      .where(
        and(
          eq(auditLog.action, CONTACT_ANOMALY_ACTION),
          eq(auditLog.entityType, "user"),
          eq(auditLog.entityId, userId),
        ),
      )
      .orderBy(desc(auditLog.createdAt))
      .limit(20),
    db
      .select({
        at: auditLog.createdAt,
        action: auditLog.action,
        data: auditLog.data,
        actor: user.email,
      })
      .from(auditLog)
      .leftJoin(user, eq(user.id, auditLog.actorId))
      .where(
        and(
          inArray(auditLog.action, [...USER_AUDIT_ACTIONS]),
          eq(auditLog.entityType, "user"),
          eq(auditLog.entityId, userId),
        ),
      )
      .orderBy(desc(auditLog.createdAt))
      .limit(50),
  ]);
  return {
    owner,
    listings: ownListings.map((row) => ({ ...row, title: row.title ?? "Sin título" })),
    contacts: contacts.map((row) => ({ ...row, title: row.title ?? "Sin título" })),
    anomalies: anomalies.map((row) => {
      const data = row.data as { contactsLast24h?: unknown } | null;
      return {
        at: row.at,
        contactsLast24h: typeof data?.contactsLast24h === "number" ? data.contactsLast24h : null,
      };
    }),
    history: history.map((row) => {
      const data = row.data as { reason?: unknown } | null;
      return {
        at: row.at,
        action: USER_AUDIT_LABELS[row.action as (typeof USER_AUDIT_ACTIONS)[number]] ?? row.action,
        actor: row.actor,
        detail: typeof data?.reason === "string" ? data.reason : null,
      };
    }),
  };
}

// --- Bloqueos -----------------------------------------------------------------------------------

export type BlockedIdentityRow = {
  id: string;
  kind: "phone" | "dni" | "email";
  /** El teléfono o el email; para un DNI, nada: se guarda solo su huella. */
  display: string;
  reason: string | null;
  createdAt: Date;
  createdBy: string | null;
  /** Cuentas que hoy tienen ese dato. */
  accounts: { id: string; email: string }[];
};

export async function listBlockedIdentities(db: Database): Promise<BlockedIdentityRow[]> {
  const rows = await db
    .select({
      id: blockedIdentities.id,
      kind: blockedIdentities.kind,
      value: blockedIdentities.value,
      reason: blockedIdentities.reason,
      createdAt: blockedIdentities.createdAt,
      createdBy: user.email,
    })
    .from(blockedIdentities)
    .leftJoin(user, eq(user.id, blockedIdentities.createdBy))
    .orderBy(desc(blockedIdentities.createdAt));

  const phones = rows.filter((row) => row.kind === "phone").map((row) => row.value);
  const dnis = rows.filter((row) => row.kind === "dni").map((row) => row.value);
  const emails = rows.filter((row) => row.kind === "email").map((row) => row.value);
  const conditions = [
    phones.length ? inArray(userProfiles.whatsappE164, phones) : undefined,
    dnis.length ? inArray(userProfiles.dniHash, dnis) : undefined,
    emails.length ? inArray(sql`lower(${user.email})`, emails) : undefined,
  ].filter((condition): condition is SQL => condition !== undefined);
  const matches = conditions.length
    ? await db
        .select({
          id: user.id,
          email: user.email,
          phone: userProfiles.whatsappE164,
          dniHash: userProfiles.dniHash,
        })
        .from(user)
        .leftJoin(userProfiles, eq(userProfiles.userId, user.id))
        .where(or(...conditions))
    : [];

  return rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    display: row.kind === "dni" ? "DNI (guardado como huella)" : row.value,
    reason: row.reason,
    createdAt: row.createdAt,
    createdBy: row.createdBy,
    accounts: matches
      .filter((account) =>
        row.kind === "phone"
          ? account.phone === row.value
          : row.kind === "dni"
            ? account.dniHash === row.value
            : account.email.toLowerCase() === row.value,
      )
      .map((account) => ({ id: account.id, email: account.email })),
  }));
}
