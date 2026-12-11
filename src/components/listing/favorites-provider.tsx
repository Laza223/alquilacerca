"use client";

/**
 * Favoritos de la sesión, para pintar los corazones. Se piden desde el navegador para que las
 * páginas públicas sigan armadas en el servidor y en caché (no dependen de quién mira).
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { listFavoriteCodesAction, setFavoriteAction } from "@/app/(public)/actions";
import { useAuthAction } from "@/components/auth/login-sheet";
import { authClient } from "@/modules/auth/auth-client";

type FavoritesContextValue = {
  isSaved: (code: number) => boolean;
  toggle: (code: number) => void;
  error: string | null;
};

const FavoritesContext = createContext<FavoritesContextValue | null>(null);

export function FavoritesProvider({ children }: { children: ReactNode }) {
  const { data: session } = authClient.useSession();
  const userId = session?.user.id ?? null;
  // Los códigos se guardan junto con la cuenta a la que pertenecen: al salir o cambiar de
  // cuenta, los corazones se vacían sin esperar a nada.
  const [loaded, setLoaded] = useState<{ userId: string; codes: ReadonlySet<number> } | null>(null);
  const codes = useMemo<ReadonlySet<number>>(
    () => (loaded && loaded.userId === userId ? loaded.codes : new Set()),
    [loaded, userId],
  );
  const setCodes = useCallback(
    (update: (current: ReadonlySet<number>) => ReadonlySet<number>) => {
      if (!userId) return;
      setLoaded((current) => ({
        userId,
        codes: update(current && current.userId === userId ? current.codes : new Set()),
      }));
    },
    [userId],
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void listFavoriteCodesAction().then((list) => {
      if (!cancelled) setLoaded({ userId, codes: new Set(list) });
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const save = useCallback(
    async (code: number, saved: boolean) => {
      setError(null);
      setCodes((current) => {
        const next = new Set(current);
        if (saved) next.add(code);
        else next.delete(code);
        return next;
      });
      const result = await setFavoriteAction(code, saved);
      if (!result.ok) {
        setCodes((current) => {
          const next = new Set(current);
          if (saved) next.delete(code);
          else next.add(code);
          return next;
        });
        setError(
          result.reason === "unavailable"
            ? "Esa propiedad ya no está disponible."
            : "No pudimos guardar el cambio. Probá de nuevo.",
        );
      }
    },
    [setCodes],
  );

  // Sin sesión, el corazón abre el login y al volver guarda el aviso (no lo alterna).
  const requireThenSave = useAuthAction(
    "guardar",
    "Ingresá para guardar esta propiedad",
    (intent) => {
      if (intent.code) void save(intent.code, true);
    },
  );

  const toggle = useCallback(
    (code: number) => {
      if (!userId) {
        requireThenSave({ code });
        return;
      }
      void save(code, !codes.has(code));
    },
    [codes, requireThenSave, save, userId],
  );

  const value = useMemo(
    () => ({ isSaved: (code: number) => codes.has(code), toggle, error }),
    [codes, toggle, error],
  );
  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
}

export function useFavorites(): FavoritesContextValue {
  const context = useContext(FavoritesContext);
  if (!context) throw new Error("Falta FavoritesProvider");
  return context;
}
