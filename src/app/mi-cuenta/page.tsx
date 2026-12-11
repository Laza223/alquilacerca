import { Bell, ChevronRight, Heart, Megaphone, ShieldCheck, UserRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { count, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { favorites, savedSearches } from "@/db/schema";
import { isActiveAdmin } from "@/modules/auth/guards";
import { adminEmailSet, requireUser } from "@/modules/auth/session";
import { countOwnerListings } from "@/modules/listings/owner";

export const metadata: Metadata = { title: { absolute: "Mi cuenta · AlquilaCerca" } };

/** P-40: accesos a Mis avisos, Favoritos, Alertas y Perfil. Con avisos, Mis avisos va primero. */
export default async function AccountPage() {
  const user = await requireUser("/mi-cuenta");
  const db = getDb();
  const [[favoriteCount], [alertCount], listingsTotal] = await Promise.all([
    db.select({ value: count() }).from(favorites).where(eq(favorites.userId, user.id)),
    db.select({ value: count() }).from(savedSearches).where(eq(savedSearches.userId, user.id)),
    countOwnerListings(db, user.id),
  ]);
  const favoritesTotal = favoriteCount?.value ?? 0;
  const alertsTotal = alertCount?.value ?? 0;

  const ownerEntry = {
    href: "/mi-cuenta/avisos",
    icon: Megaphone,
    title: "Mis avisos",
    detail:
      listingsTotal === 0
        ? "Publicá tu propiedad"
        : listingsTotal === 1
          ? "1 aviso"
          : `${listingsTotal} avisos`,
  };
  const entries = [
    ...(listingsTotal > 0 ? [ownerEntry] : []),
    {
      href: "/mi-cuenta/favoritos",
      icon: Heart,
      title: "Favoritos",
      detail:
        favoritesTotal === 0
          ? "Todavía no guardaste avisos"
          : favoritesTotal === 1
            ? "1 aviso guardado"
            : `${favoritesTotal} avisos guardados`,
    },
    {
      href: "/mi-cuenta/alertas",
      icon: Bell,
      title: "Alertas",
      detail:
        alertsTotal === 0
          ? "Te avisamos por email cuando entra algo nuevo"
          : alertsTotal === 1
            ? "1 alerta"
            : `${alertsTotal} alertas`,
    },
    ...(listingsTotal > 0 ? [] : [ownerEntry]),
    {
      href: "/mi-cuenta/perfil",
      icon: UserRound,
      title: "Perfil",
      detail: "Tus datos y cerrar sesión",
    },
  ];

  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="type-h1 text-text">Mi cuenta</h1>
        <p className="type-body break-all text-text-muted">{user.email}</p>
      </header>
      <nav aria-label="Secciones de tu cuenta">
        <ul className="flex flex-col gap-3">
          {entries.map(({ href, icon: Icon, title, detail }) => (
            <li key={href}>
              <Link
                href={href}
                className="flex min-h-16 items-center gap-4 rounded-xl border border-border bg-card p-4 text-text shadow-card transition-[border-color,background-color] duration-150 hover:border-border-strong hover:bg-surface"
              >
                <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-surface text-text">
                  <Icon className="size-5" aria-hidden />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="type-h3">{title}</span>
                  <span className="type-small text-text-muted">{detail}</span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-text-muted" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {isActiveAdmin(user, adminEmailSet()) ? (
        <Link
          href="/admin"
          className="flex min-h-16 items-center gap-4 rounded-xl border border-border bg-card p-4 text-text shadow-card transition-[border-color,background-color] duration-150 hover:border-border-strong hover:bg-surface"
        >
          <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-text">
            <ShieldCheck className="size-5" aria-hidden />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="type-h3">Administración</span>
            <span className="type-small text-text-muted">Revisión, precios, órdenes y más</span>
          </span>
          <ChevronRight className="size-5 shrink-0 text-text-muted" aria-hidden />
        </Link>
      ) : null}
    </>
  );
}
