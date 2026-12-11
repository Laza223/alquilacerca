"use client";

import { BedSingle, Building, Building2, House, Store, Warehouse } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { secondsSince, track } from "@/components/tracking/track";
import { cn } from "cn";
import { chooseTypeAction } from "@/app/publicar/actions";
import { PROPERTY_TYPE_LABELS, PROPERTY_TYPES, type PropertyType } from "@/modules/listings/labels";
import { usePublishFlow } from "../publish-flow";
import { StepFrame } from "../step-frame";

const ICONS: Record<PropertyType, typeof House> = {
  apartment: Building2,
  house: House,
  ph: Warehouse,
  room: BedSingle,
  shop: Store,
  office: Building,
};

/**
 * P-21: seis opciones grandes. Elegir avanza solo, sin botón.
 * Al editar no guarda nada: lleva a las características con el tipo nuevo (`?tipo=`), que se guarda
 * junto con ellas.
 */
export function TypeStep({
  current,
  fresh,
  featuresHref,
}: {
  current: PropertyType | null;
  fresh: boolean;
  featuresHref?: string;
}) {
  const router = useRouter();
  const flow = usePublishFlow();
  const [selected, setSelected] = useState<PropertyType | null>(current);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const startedAt = useRef(0);
  useEffect(() => {
    startedAt.current = Date.now();
  }, []);

  async function choose(propertyType: PropertyType) {
    if (pending) return;
    setSelected(propertyType);
    setPending(true);
    setError(null);
    if (flow.mode === "edit" && featuresHref) {
      router.push(`${featuresHref}?tipo=${propertyType}`);
      return;
    }
    try {
      const result = await chooseTypeAction({ propertyType, fresh });
      if (!result.ok) {
        setError(result.fieldErrors._form ?? result.fieldErrors.propertyType ?? "Probá de nuevo.");
        setPending(false);
        return;
      }
      track("publish_step_completed", {
        step: "type",
        property_type: propertyType,
        seconds: secondsSince(startedAt.current),
      });
      router.push(result.next);
    } catch {
      setError("Sin conexión. Elegí de nuevo cuando vuelva la conexión.");
      setPending(false);
    }
  }

  return (
    <StepFrame
      step="type"
      title={flow.mode === "edit" ? "¿Qué tipo de propiedad es?" : "¿Qué vas a alquilar?"}
      description={
        flow.mode === "edit"
          ? "Cambiar el tipo manda la publicación a revisión. Después revisás las características."
          : undefined
      }
      backHref="/publicar"
      formError={error}
    >
      <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Tipo de propiedad">
        {PROPERTY_TYPES.map((type) => {
          const Icon = ICONS[type];
          const isSelected = selected === type;
          return (
            <button
              key={type}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={pending}
              onClick={() => choose(type)}
              className={cn(
                "flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 px-3 py-4 text-center font-medium text-text shadow-card transition-[transform,background-color,border-color,box-shadow] duration-150 active:scale-[0.98] motion-reduce:transition-none",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60",
                isSelected
                  ? "border-primary bg-primary-tint"
                  : "border-border bg-card hover:border-border-strong hover:shadow-card-hover",
              )}
            >
              <Icon
                className={cn("size-8", isSelected ? "text-primary" : "text-text-muted")}
                aria-hidden
              />
              {PROPERTY_TYPE_LABELS[type].short}
            </button>
          );
        })}
      </div>
    </StepFrame>
  );
}
