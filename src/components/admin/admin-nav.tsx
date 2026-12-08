"use client";

import { cn } from "cn";
import Link from "next/link";
import { usePathname } from "next/navigation";

export const ADMIN_SECTIONS = [
  { href: "/admin", label: "Tablero" },
  { href: "/admin/revision", label: "Revisión" },
  { href: "/admin/avisos", label: "Avisos" },
  { href: "/admin/usuarios", label: "Usuarios" },
  { href: "/admin/bloqueos", label: "Bloqueos" },
  { href: "/admin/localidades", label: "Localidades" },
  { href: "/admin/precios", label: "Precios" },
  { href: "/admin/ordenes", label: "Órdenes" },
  { href: "/admin/arrepentimientos", label: "Arrepentimientos" },
  { href: "/admin/configuracion", label: "Configuración" },
] as const;

function isCurrent(pathname: string, href: string) {
  return href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);
}

/** Navegación del panel. En celular se desliza de costado. */
export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Administración" className="-mx-4 overflow-x-auto px-4">
      <ul className="flex w-max gap-1 border-b border-border">
        {ADMIN_SECTIONS.map((section) => {
          const current = isCurrent(pathname, section.href);
          return (
            <li key={section.href}>
              <Link
                href={section.href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "inline-flex h-11 items-center border-b-2 px-3 text-base whitespace-nowrap",
                  current
                    ? "border-primary font-semibold text-primary"
                    : "border-transparent text-text-muted hover:text-text",
                )}
              >
                {section.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
