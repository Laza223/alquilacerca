"use client";

import { CloudUpload, TriangleAlert, WifiOff } from "lucide-react";
import { useUploadQueue } from "./upload-queue";

/** Línea chica arriba del quiz: cuántas fotos siguen subiendo mientras se avanza de paso. */
export function UploadStatusLine() {
  const { items, offline } = useUploadQueue();
  const active = items.filter((item) => item.status !== "done" && item.status !== "error").length;
  const failed = items.filter((item) => item.status === "error").length;
  if (active === 0 && failed === 0) return null;

  let icon = <CloudUpload className="size-4" aria-hidden />;
  let text = active === 1 ? "Subiendo 1 foto…" : `Subiendo ${active} fotos…`;
  if (offline && active > 0) {
    icon = <WifiOff className="size-4" aria-hidden />;
    text = "Fotos en pausa, sin conexión";
  } else if (active === 0) {
    icon = <TriangleAlert className="size-4 text-danger" aria-hidden />;
    text = failed === 1 ? "1 foto no se subió" : `${failed} fotos no se subieron`;
  }
  return (
    <p role="status" className="flex items-center gap-1.5 type-small text-text-muted">
      {icon}
      {text}
    </p>
  );
}
