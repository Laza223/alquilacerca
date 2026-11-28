"use client";

import type { ReactNode } from "react";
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

const MESSAGES = {
  contact: {
    title: "Muy pronto vas a poder escribirle al dueño",
    description:
      "Estamos terminando el contacto por WhatsApp. Mientras tanto, anotate el código del aviso.",
  },
  favorite: {
    title: "Muy pronto vas a poder guardar avisos",
    description: "Estamos terminando los favoritos. Vas a poder guardarlos con tu cuenta.",
  },
  alert: {
    title: "Muy pronto te vamos a poder avisar",
    description: "Estamos terminando las alertas por email para cuando aparezca algo en tu zona.",
  },
  report: {
    title: "Muy pronto vas a poder reportar avisos",
    description: "Si ves algo raro en este aviso, en unos días vas a poder avisarnos desde acá.",
  },
} as const;

type ComingSoonSheetProps = {
  kind: keyof typeof MESSAGES;
  /** El botón que abre la hoja. */
  children: ReactNode;
};

/** Los botones de M4 (contacto, favoritos, alertas y reportes) ya están, pero todavía no hacen nada. */
export function ComingSoonSheet({ kind, children }: ComingSoonSheetProps) {
  const message = MESSAGES[kind];
  return (
    <Drawer>
      <DrawerTrigger asChild>{children}</DrawerTrigger>
      <DrawerContent>
        <div className="mx-auto w-full max-w-form">
          <DrawerHeader>
            <DrawerTitle>{message.title}</DrawerTitle>
            <DrawerDescription className="type-body text-text-muted">
              {message.description}
            </DrawerDescription>
          </DrawerHeader>
          <DrawerFooter>
            <DrawerClose asChild>
              <Button block>Entendido</Button>
            </DrawerClose>
          </DrawerFooter>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
