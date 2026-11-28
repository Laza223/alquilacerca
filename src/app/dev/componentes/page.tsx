import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ComponentGallery } from "@/components/dev/component-gallery";

export const metadata: Metadata = { title: "Componentes", robots: { index: false } };

/** Muestrario de los componentes base, para revisarlos a 360 px. Solo en desarrollo. */
export default function ComponentsPage() {
  if (process.env.NODE_ENV === "production" && process.env.SHOW_DEV_PAGES !== "true") notFound();
  return <ComponentGallery />;
}
