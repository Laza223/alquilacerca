"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { secondsSince, track } from "@/components/tracking/track";
import type { FieldErrors, PublishStep } from "@/modules/listings/validation";
import { usePublishFlow, type FlowSaveResult } from "./publish-flow";

export type StepSaveResult = { ok: true; next: string } | { ok: false; fieldErrors: FieldErrors };

type Options<T> = {
  /** Borrador al que pertenece lo escrito: evita mezclar datos de otro aviso. */
  listingId: string;
  step: PublishStep;
  propertyType: string;
  initial: T;
  /** `confirmReview`: el dueño ya aceptó que el cambio mande el aviso a revisión (solo al editar). */
  save: (values: T, confirmReview: boolean) => Promise<FlowSaveResult>;
  /** Campos que no se guardan en el navegador (por ejemplo, el DNI). */
  privateFields?: readonly (keyof T)[];
};

const storageKey = (listingId: string, step: PublishStep) => `ac:publicar:${listingId}:${step}`;

function readLocal<T>(key: string): Partial<T> | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Partial<T>) : null;
  } catch {
    return null;
  }
}

function writeLocal(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Sin espacio o en modo privado: se pierde solo el respaldo local.
  }
}

/**
 * Estado de un paso del quiz.
 * - Lo que se escribe se guarda también en el navegador, así no se pierde si se corta la conexión
 *   o se cierra la pestaña antes de guardar.
 * - Sin conexión, el envío espera y sale solo cuando vuelve (P-20 a P-27, "Sin conexión").
 * - Al guardar bien, mide el tiempo del paso (PostHog) y pasa al siguiente.
 * - Al editar un aviso publicado no usa el navegador ni mide el embudo, y si el cambio manda el
 *   aviso a revisión pide confirmación antes de guardarlo.
 */
export function useStepForm<T extends Record<string, unknown>>(options: Options<T>) {
  const { listingId, step, propertyType, initial, save, privateFields } = options;
  const router = useRouter();
  const flow = usePublishFlow();
  const editing = flow.mode === "edit";
  const key = storageKey(listingId, step);
  const [values, setValues] = useState<T>(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [pending, setPending] = useState(false);
  const [offline, setOffline] = useState(false);
  const [rejections, setRejections] = useState(0);
  const valuesRef = useRef(values);
  const startedAt = useRef(0);
  const waitingOnline = useRef(false);
  const submitRef = useRef<(confirmReview?: boolean) => Promise<void>>(async () => {});

  useEffect(() => {
    startedAt.current = Date.now();
    if (editing) return;
    const local = readLocal<T>(key);
    if (local) {
      const merged = { ...initial, ...local };
      valuesRef.current = merged;
      // localStorage solo existe en el navegador: se lee después de hidratar, una vez.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setValues(merged);
    }
    // Solo al montar: lo guardado en el navegador gana sobre lo que vino del servidor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, editing]);

  const update = useCallback(
    (patch: Partial<T>) => {
      const next = { ...valuesRef.current, ...patch };
      valuesRef.current = next;
      setValues(next);
      const backup: Partial<T> = { ...next };
      for (const field of privateFields ?? []) delete backup[field];
      if (!editing) writeLocal(key, backup);
      setErrors((current) => {
        const remaining = { ...current };
        for (const field of Object.keys(patch)) delete remaining[field];
        return remaining;
      });
    },
    [editing, key, privateFields],
  );

  const submit = useCallback(
    async (confirmReview = false): Promise<void> => {
      const waitForConnection = () => {
        setOffline(true);
        setPending(false);
        if (waitingOnline.current) return;
        waitingOnline.current = true;
        window.addEventListener(
          "online",
          () => {
            waitingOnline.current = false;
            setOffline(false);
            void submitRef.current();
          },
          { once: true },
        );
      };

      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        waitForConnection();
        return;
      }
      setPending(true);
      setErrors({});
      let result: FlowSaveResult;
      try {
        result = await save(valuesRef.current, confirmReview);
      } catch {
        // Una acción del servidor que no llega es un corte de conexión.
        waitForConnection();
        return;
      }
      if (!result.ok) {
        setPending(false);
        if ("reasons" in result) {
          flow.askConfirmation(result.reasons, () => void submitRef.current(true));
          return;
        }
        setErrors(result.fieldErrors);
        setRejections((count) => count + 1);
        return;
      }
      if (editing) {
        router.push(result.next);
        router.refresh();
        return;
      }
      try {
        window.localStorage.removeItem(key);
      } catch {
        // nada
      }
      track("publish_step_completed", {
        step,
        property_type: propertyType,
        seconds: secondsSince(startedAt.current),
      });
      router.push(result.next);
    },
    [editing, flow, key, propertyType, router, save, step],
  );

  useEffect(() => {
    submitRef.current = submit;
  }, [submit]);

  // La barra fija del botón tapa el final de la pantalla: sin esto, un error que queda ahí abajo
  // no se ve y parece que el botón no hace nada.
  useEffect(() => {
    if (rejections === 0) return;
    document.querySelector('[data-step-body] [role="alert"]')?.scrollIntoView({ block: "center" });
  }, [rejections]);

  return { values, update, errors, pending, offline, submit };
}
