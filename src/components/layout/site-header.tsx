import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { AccountMenu } from "./account-menu";

/**
 * Barra superior: logo horizontal a la izquierda; "Publicar" y la cuenta a la derecha.
 * En celular, "Publicar" queda siempre visible.
 */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-bg/95 backdrop-blur supports-[backdrop-filter]:bg-bg/85">
      <div className="mx-auto flex h-16 max-w-content items-center justify-between gap-3 px-4">
        <Link
          href="/"
          className="-ml-1 flex min-h-11 items-center rounded-lg px-1"
          aria-label="AlquilaCerca, ir a la página principal"
        >
          <Logo variant="horizontal" height={26} title="" className="sm:hidden" />
          <Logo variant="horizontal" size="md" title="" className="hidden sm:block" />
        </Link>
        <nav aria-label="Principal" className="flex items-center gap-1 sm:gap-2">
          <Button asChild variant="secondary" size="md" className="px-3 sm:px-4">
            <Link href="/publicar">
              <span className="sm:hidden">Publicar</span>
              <span className="hidden sm:inline">Soy dueño · Publicar</span>
            </Link>
          </Button>
          <AccountMenu />
        </nav>
      </div>
    </header>
  );
}
