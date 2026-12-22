"use client";

import {
  ExternalLink,
  Pause,
  Pencil,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type * as React from "react";
import {
  continueListingAction,
  ownerListingAction,
  type PanelActionResult,
} from "@/app/mi-cuenta/avisos/actions";
import {
  editIndexPath,
  featurePath,
  OWNER_LISTINGS_PATH,
  renewPath,
} from "@/app/mi-cuenta/avisos/paths";
import { ShareButton } from "@/components/listing/share-button";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { actionErrorMessage } from "@/lib/action-errors";
import type { ListingSocialShare } from "@/lib/seo";
import type { OwnerAction, OwnerPhase } from "@/modules/listings/owner";
import { MarkRentedSheet } from "./mark-rented-sheet";
import { SocialShareSheet } from "./social-share-sheet";

type Props = {
  listingId: string;
  title: string;
  phase: OwnerPhase;
  actions: OwnerAction[];
  /** Dirección de la ficha pública, si existe. */
  path: string | null;
  /** Imagen para Instagram: solo si el aviso se ve en el catálogo. */
  socialShare?: ListingSocialShare | null;
};

/** Acciones de P-51 según el estado del aviso. La más importante va primero y grande. */
export function ListingActions({ listingId, title, phase, actions, path, socialShare }: Props) {
  const router = useRouter();
  const [pending, setPending] = useState<OwnerAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const has = (action: OwnerAction) => actions.includes(action);

  async function run(action: "pause" | "resume" | "republish") {
    setPending(action);
    setError(null);
    const result = await ownerListingAction({ listingId, action }).catch(
      (caught): PanelActionResult => ({ ok: false, message: actionErrorMessage(caught) }),
    );
    setPending(null);
    if (!result.ok) setError(result.message);
    router.refresh();
  }

  const continueLabel =
    phase === "draft" ? "Seguir publicando" : phase === "pending_payment" ? "Pagar" : "Ver estado";

  return (
    <section aria-label="Acciones" className="flex flex-col gap-3">
      {has("continue_draft") || has("pay") || has("see_review") ? (
        <form action={continueListingAction.bind(null, listingId)}>
          <Button type="submit" block>
            {continueLabel}
          </Button>
        </form>
      ) : null}
      <MarkRentedSheet listingId={listingId} available={has("mark_rented")} block />
      {has("republish") ? (
        <Button
          type="button"
          block
          onClick={() => run("republish")}
          disabled={pending !== null}
          aria-busy={pending === "republish" || undefined}
        >
          <RotateCcw aria-hidden />
          {pending === "republish" ? "Publicando…" : "Volver a publicar"}
        </Button>
      ) : null}
      {phase === "expired" && has("renew") ? (
        <Button asChild block>
          <Link href={renewPath(listingId)}>
            <RefreshCw aria-hidden />
            Renovar
          </Link>
        </Button>
      ) : null}

      {error ? (
        <p role="alert" className="type-small text-danger">
          {error}
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-2">
        {has("pause") ? (
          <ActionButton
            icon={<Pause aria-hidden />}
            onClick={() => run("pause")}
            busy={pending === "pause"}
            disabled={pending !== null}
          >
            {pending === "pause" ? "Pausando…" : "Pausar"}
          </ActionButton>
        ) : null}
        {has("resume") ? (
          <ActionButton
            icon={<Play aria-hidden />}
            onClick={() => run("resume")}
            busy={pending === "resume"}
            disabled={pending !== null}
          >
            {pending === "resume" ? "Reanudando…" : "Reanudar"}
          </ActionButton>
        ) : null}
        {has("edit") ? (
          <ActionLink href={editIndexPath(listingId)} icon={<Pencil aria-hidden />}>
            Editar
          </ActionLink>
        ) : null}
        {has("renew") && phase !== "expired" ? (
          <ActionLink href={renewPath(listingId)} icon={<RefreshCw aria-hidden />}>
            Renovar
          </ActionLink>
        ) : null}
        {has("feature") ? (
          <ActionLink href={featurePath(listingId)} icon={<Sparkles aria-hidden />}>
            Destacar
          </ActionLink>
        ) : null}
        {has("view") && path ? (
          <ActionLink href={path} icon={<ExternalLink aria-hidden />}>
            Ver ficha
          </ActionLink>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          {has("share") && path ? <ShareButton title={title} url={path} /> : null}
          {has("share") && socialShare ? <SocialShareSheet share={socialShare} /> : null}
        </div>
        {has("delete") ? <DeleteSheet listingId={listingId} draft={phase === "draft"} /> : null}
      </div>
    </section>
  );
}

function ActionButton({
  icon,
  children,
  onClick,
  busy,
  disabled,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
  onClick: () => void;
  busy: boolean;
  disabled: boolean;
}) {
  return (
    <Button
      type="button"
      variant="secondary"
      size="md"
      onClick={onClick}
      disabled={disabled}
      aria-busy={busy || undefined}
    >
      {icon}
      {children}
    </Button>
  );
}

function ActionLink({
  href,
  icon,
  children,
}: {
  href: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Button asChild variant="secondary" size="md">
      <Link href={href}>
        {icon}
        {children}
      </Link>
    </Button>
  );
}

/** Eliminar pide confirmación: no se puede deshacer. */
function DeleteSheet({ listingId, draft }: { listingId: string; draft: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setPending(true);
    setError(null);
    const result = await ownerListingAction({ listingId, action: "delete" }).catch(
      (caught): PanelActionResult => ({ ok: false, message: actionErrorMessage(caught) }),
    );
    if (!result.ok) {
      setPending(false);
      setError(result.message);
      return;
    }
    router.push(OWNER_LISTINGS_PATH);
    router.refresh();
  }

  return (
    <Drawer>
      <DrawerTrigger asChild>
        <Button type="button" variant="danger" size="md">
          <Trash2 aria-hidden />
          Eliminar
        </Button>
      </DrawerTrigger>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>¿Eliminar la publicación?</DrawerTitle>
          <DrawerDescription>
            {draft
              ? "Se borra el borrador con sus fotos. No se puede deshacer."
              : "Deja de verse y sale de tu panel. No se puede deshacer."}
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
            variant="danger"
            block
            onClick={confirm}
            disabled={pending}
            aria-busy={pending || undefined}
            data-testid="confirm-delete"
          >
            {pending ? "Eliminando…" : "Sí, eliminar"}
          </Button>
          <DrawerClose asChild>
            <Button type="button" variant="secondary" block>
              Cancelar
            </Button>
          </DrawerClose>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
