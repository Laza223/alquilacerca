"use client";

import {
  Bell,
  CircleUserRound,
  Heart,
  LogOut,
  Megaphone,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { authClient } from "@/modules/auth/auth-client";

/**
 * Acceso a la cuenta en la barra superior. Se resuelve en el navegador para que las
 * páginas públicas sigan saliendo armadas del servidor y en caché.
 */
export function AccountMenu() {
  const { data: session, isPending } = authClient.useSession();
  const pathname = usePathname();
  const router = useRouter();
  const [isAdmin, setIsAdmin] = useState(false);
  const signedIn = Boolean(session);

  // El rol no viaja en la sesión del navegador: se pregunta aparte, solo con sesión iniciada.
  useEffect(() => {
    if (!signedIn) return;
    let active = true;
    fetch("/api/cuenta/admin", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : { admin: false }))
      .then((data: { admin?: boolean }) => active && setIsAdmin(data.admin === true))
      .catch(() => active && setIsAdmin(false));
    return () => {
      active = false;
    };
  }, [signedIn]);

  if (isPending) return <Skeleton className="h-11 w-11 rounded-full" />;

  if (!session) {
    const returnTo = pathname && !pathname.startsWith("/ingresar") ? pathname : "/";
    return (
      <Button asChild variant="text" size="md" className="px-3 sm:px-4">
        <Link href={`/ingresar?volver=${encodeURIComponent(returnTo)}`}>Ingresar</Link>
      </Button>
    );
  }

  const label = session.user.name || session.user.email;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`Tu cuenta: ${label}`}>
          <CircleUserRound className="size-6 text-text" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        <DropdownMenuLabel className="truncate font-normal text-text-muted">
          {session.user.email}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {[
          { href: "/mi-cuenta/avisos", label: "Mis avisos", icon: Megaphone },
          { href: "/mi-cuenta/favoritos", label: "Favoritos", icon: Heart },
          { href: "/mi-cuenta/alertas", label: "Alertas", icon: Bell },
          { href: "/mi-cuenta", label: "Mi cuenta", icon: UserRound },
        ].map(({ href, label: text, icon: Icon }) => (
          <DropdownMenuItem key={href} asChild className="min-h-11 cursor-pointer text-base">
            <Link href={href}>
              <Icon aria-hidden="true" />
              {text}
            </Link>
          </DropdownMenuItem>
        ))}
        {signedIn && isAdmin ? (
          <DropdownMenuItem asChild className="min-h-11 cursor-pointer text-base">
            <Link href="/admin">
              <ShieldCheck aria-hidden="true" />
              Administración
            </Link>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="min-h-11 cursor-pointer text-base"
          onSelect={async () => {
            await authClient.signOut();
            router.refresh();
          }}
        >
          <LogOut aria-hidden="true" />
          Salir
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
