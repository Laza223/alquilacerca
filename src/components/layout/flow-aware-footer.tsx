"use client";

import { usePathname } from "next/navigation";
import type * as React from "react";
import { hidesFooter } from "@/lib/flow-paths";

/**
 * Muestra el pie salvo en los quiz, el ingreso y la edición de avisos (`hidesFooter`). El pie en
 * sí se arma en el servidor y llega como `children`; acá solo se decide si se muestra.
 */
export function FlowAwareFooter({ children }: { children: React.ReactNode }) {
  return hidesFooter(usePathname()) ? null : children;
}
