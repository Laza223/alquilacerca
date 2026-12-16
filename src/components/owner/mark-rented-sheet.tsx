"use client";

import { PartyPopper } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ownerListingAction } from "@/app/mi-cuenta/avisos/actions";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { actionErrorMessage } from "@/lib/action-errors";

/**
 * P-54: confirmar "Ya lo alquilé". Confirmación corta y, después, un agradecimiento. Es la acción
 * más visible de un aviso publicado (P-50).
 *
 * Queda montada aunque el aviso ya no se pueda marcar (`available` falso): al confirmar, la acción
 * refresca la página y, si la hoja se desmontara, el agradecimiento desaparecería antes de verse.
 */
export function MarkRentedSheet({
  listingId,
  available,
  block,
}: {
  listingId: string;
  available: boolean;
  block?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setPending(true);
    setError(null);
    const result = await ownerListingAction({ listingId, action: "mark_rented" }).catch(
      (caught) => ({ ok: false as const, message: actionErrorMessage(caught) }),
    );
    setPending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setDone(true);
  }

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (!next && done) {
      setDone(false);
      router.refresh();
    }
  }

  if (!available && !open) return null;
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      {available ? (
        <DrawerTrigger asChild>
          <Button type="button" block={block} data-testid="mark-rented">
            Ya lo alquilé
          </Button>
        </DrawerTrigger>
      ) : null}
      <DrawerContent>
        {done ? (
          <>
            <DrawerHeader>
              <PartyPopper className="mx-auto size-8 text-primary" aria-hidden />
              <DrawerTitle>¡Felicitaciones!</DrawerTitle>
              <DrawerDescription>
                Gracias por avisarnos. La publicación ya no recibe contactos.
              </DrawerDescription>
            </DrawerHeader>
            <DrawerFooter>
              <Button type="button" block onClick={() => onOpenChange(false)}>
                Listo
              </Button>
            </DrawerFooter>
          </>
        ) : (
          <>
            <DrawerHeader>
              <DrawerTitle>¿Ya lo alquilaste?</DrawerTitle>
              <DrawerDescription>
                La publicación deja de recibir contactos y muestra el cartel “Alquilado”. Si se cae
                el alquiler, la volvés a publicar desde acá mientras dure la vigencia.
              </DrawerDescription>
            </DrawerHeader>
            <DrawerFooter>
              {error ? (
                <p role="alert" className="type-small text-danger">
                  {error}
                </p>
              ) : null}
              <Button
                type="button"
                block
                onClick={confirm}
                disabled={pending}
                aria-busy={pending || undefined}
                data-testid="confirm-rented"
              >
                {pending ? "Guardando…" : "Sí, ya lo alquilé"}
              </Button>
              <Button type="button" variant="secondary" block onClick={() => setOpen(false)}>
                Todavía no
              </Button>
            </DrawerFooter>
          </>
        )}
      </DrawerContent>
    </Drawer>
  );
}
