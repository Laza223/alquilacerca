"use client";

/**
 * Login contextual (P-62). Una sola hoja para todo el sitio: la abre cualquier acción que pide
 * sesión (contactar, guardar, crear una alerta, reportar) con una línea que dice para qué.
 *
 * Al terminar, la persona queda en el mismo lugar y la acción sigue sola:
 * - con el código por email, todo pasa dentro de la hoja y se llama al manejador de la acción;
 * - con Google, que sale de la página, la vuelta trae `?accion=…` (y `aviso`, `frecuencia` o
 *   `localidad`) en la misma dirección; el manejador la lee, la ejecuta y limpia la dirección.
 */
import { LoginLegalNotice } from "./login-legal-notice";
import { Info } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type * as React from "react";
import {
  Suspense,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { detectInAppBrowser, inAppBrowserName, type InAppBrowser } from "@/lib/in-app-browser";
import { useResetOnRestore } from "@/components/use-reset-on-restore";
import { actionErrorMessage } from "@/lib/action-errors";
import { authClient, googleErrorMessage } from "@/modules/auth/auth-client";
import { EmailCodeForm } from "./email-code-form";
import { GoogleIcon } from "./google-icon";

export type LoginAction = "contactar" | "guardar" | "alerta" | "reportar";

/** Lo que la persona quería hacer. Viaja en la dirección cuando el login sale de la página. */
export type LoginIntent = {
  action: LoginAction;
  code?: number;
  frequency?: string;
  locality?: string;
};

type Handler = (intent: LoginIntent) => void;

type LoginSheetContextValue = {
  requireLogin: (intent: LoginIntent, reason: string) => void;
  register: (action: LoginAction, handler: Handler) => () => void;
  turnstileSiteKey: string;
};

const LoginSheetContext = createContext<LoginSheetContextValue | null>(null);

const PARAMS = { action: "accion", code: "aviso", frequency: "frecuencia", locality: "localidad" };
const ACTIONS: readonly LoginAction[] = ["contactar", "guardar", "alerta", "reportar"];

const noSubscription = () => () => undefined;

function intentFromParams(params: URLSearchParams): LoginIntent | null {
  const action = params.get(PARAMS.action);
  if (!action || !ACTIONS.includes(action as LoginAction)) return null;
  const intent: LoginIntent = { action: action as LoginAction };
  const code = Number(params.get(PARAMS.code));
  if (Number.isSafeInteger(code) && code > 0) intent.code = code;
  const frequency = params.get(PARAMS.frequency);
  if (frequency) intent.frequency = frequency;
  const locality = params.get(PARAMS.locality);
  if (locality) intent.locality = locality;
  return intent;
}

function withoutIntent(params: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(params);
  for (const name of Object.values(PARAMS)) next.delete(name);
  return next;
}

export function LoginSheetProvider({
  children,
  googleEnabled,
  turnstileSiteKey,
}: {
  children: ReactNode;
  googleEnabled: boolean;
  turnstileSiteKey: string;
}) {
  const router = useRouter();
  const { refetch } = authClient.useSession();
  const handlers = useRef(new Map<LoginAction, Handler>());
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [intent, setIntent] = useState<LoginIntent | null>(null);
  const inApp = useSyncExternalStore<InAppBrowser | null>(
    noSubscription,
    () => detectInAppBrowser(navigator.userAgent),
    () => null,
  );
  const [googlePending, setGooglePending] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [returnUrl, setReturnUrl] = useState("/");

  const register = useCallback((action: LoginAction, handler: Handler) => {
    handlers.current.set(action, handler);
    return () => {
      if (handlers.current.get(action) === handler) handlers.current.delete(action);
    };
  }, []);

  const requireLogin = useCallback((next: LoginIntent, why: string) => {
    const params = withoutIntent(new URLSearchParams(window.location.search));
    params.set(PARAMS.action, next.action);
    if (next.code) params.set(PARAMS.code, String(next.code));
    if (next.frequency) params.set(PARAMS.frequency, next.frequency);
    if (next.locality) params.set(PARAMS.locality, next.locality);
    setReturnUrl(`${window.location.pathname}?${params.toString()}`);
    setIntent(next);
    setReason(why);
    setGoogleError(null);
    setFormKey((key) => key + 1);
    setOpen(true);
  }, []);

  async function signedIn() {
    await refetch();
    setOpen(false);
    router.refresh();
    // Un instante para que la página se vuelva a pintar con la sesión antes de seguir.
    await new Promise((resolve) => setTimeout(resolve, 50));
    if (intent) handlers.current.get(intent.action)?.(intent);
  }

  const resetGoogle = useCallback(() => setGooglePending(false), []);
  useResetOnRestore(resetGoogle);

  async function google() {
    setGooglePending(true);
    setGoogleError(null);
    let failure: string | null;
    try {
      const { error } = await authClient.signIn.social({
        provider: "google",
        callbackURL: returnUrl,
      });
      failure = error ? googleErrorMessage(error) : null;
    } catch (caught) {
      failure = actionErrorMessage(caught);
    }
    if (failure) {
      setGoogleError(failure);
      setGooglePending(false);
    }
  }

  const googleButton = googleEnabled ? (
    <Button
      variant="google"
      block
      disabled={googlePending}
      onClick={() => void google()}
      key="google"
    >
      <GoogleIcon />
      Continuar con Google
    </Button>
  ) : null;

  const emailForm = (
    <EmailCodeForm
      key={`email-${formKey}`}
      variant="sheet"
      returnTo={returnUrl}
      turnstileSiteKey={turnstileSiteKey}
      onSignedIn={signedIn}
    />
  );

  const value = useMemo(
    () => ({ requireLogin, register, turnstileSiteKey }),
    [requireLogin, register, turnstileSiteKey],
  );

  return (
    <LoginSheetContext.Provider value={value}>
      {children}
      <Suspense fallback={null}>
        <IntentFromUrl handlers={handlers} />
      </Suspense>
      <Drawer open={open} onOpenChange={setOpen} repositionInputs={false}>
        <DrawerContent aria-describedby="login-sheet-description">
          <div className="mx-auto flex w-full max-w-form flex-col gap-4 overflow-y-auto px-4 pb-6">
            <DrawerHeader className="px-0">
              <DrawerTitle className="type-h2">{reason || "Ingresá a tu cuenta"}</DrawerTitle>
              <DrawerDescription id="login-sheet-description" className="type-body text-text-muted">
                Es gratis y sin contraseña. Así protegemos a los dueños de inmobiliarias y spam.
              </DrawerDescription>
            </DrawerHeader>
            {inApp ? (
              <>
                {emailForm}
                {googleButton}
                {googleButton ? (
                  <Alert variant="info" data-testid="in-app-note">
                    <Info aria-hidden="true" />
                    <AlertDescription>
                      Google no deja ingresar desde el navegador de {inAppBrowserName(inApp)}. Usá
                      el código por email.
                    </AlertDescription>
                  </Alert>
                ) : null}
              </>
            ) : (
              <>
                {googleButton}
                {googleButton ? (
                  <p className="text-center type-small text-text-muted">
                    o con un código por email
                  </p>
                ) : null}
                {emailForm}
              </>
            )}
            {googleError ? (
              <p role="alert" className="type-small text-danger">
                {googleError}
              </p>
            ) : null}
            <LoginLegalNotice />
          </div>
        </DrawerContent>
      </Drawer>
    </LoginSheetContext.Provider>
  );
}

/** Vuelta de Google: la acción viene en la dirección. La ejecuta una vez y limpia la dirección. */
function IntentFromUrl({ handlers }: { handlers: React.RefObject<Map<LoginAction, Handler>> }) {
  const router = useRouter();
  const pathname = usePathname();
  const query = useSearchParams().toString();
  const { data: session, isPending } = authClient.useSession();
  const handled = useRef<string | null>(null);

  useEffect(() => {
    if (isPending || !session) return;
    const params = new URLSearchParams(query);
    const pending = intentFromParams(params);
    if (!pending) return;
    const key = `${pathname}?${query}`;
    if (handled.current === key) return;
    const handler = handlers.current.get(pending.action);
    if (!handler) return;
    handled.current = key;
    const rest = withoutIntent(params).toString();
    router.replace(rest ? `${pathname}?${rest}` : pathname, { scroll: false });
    handler(pending);
  }, [handlers, isPending, session, query, pathname, router]);

  return null;
}

function useLoginSheet(): LoginSheetContextValue {
  const context = useContext(LoginSheetContext);
  if (!context) throw new Error("Falta LoginSheetProvider");
  return context;
}

/**
 * Una acción que pide sesión. Devuelve `run`: con sesión ejecuta `handler` al instante; sin
 * sesión abre la hoja de login y lo ejecuta al volver. Registrá una sola por acción y página.
 */
export function useAuthAction(
  action: LoginAction,
  reason: string,
  handler: (intent: LoginIntent) => void,
) {
  const { requireLogin, register } = useLoginSheet();
  const { data: session } = authClient.useSession();
  const latest = useRef(handler);
  useEffect(() => {
    latest.current = handler;
  });
  useEffect(() => register(action, (intent) => latest.current(intent)), [action, register]);
  return useCallback(
    (extra: Omit<LoginIntent, "action"> = {}) => {
      const intent = { action, ...extra };
      if (session) latest.current(intent);
      else requireLogin(intent, reason);
    },
    [action, reason, requireLogin, session],
  );
}

/** Clave pública de Turnstile, para las hojas que la necesitan (contacto y reporte). */
export function useTurnstileSiteKey(): string {
  return useLoginSheet().turnstileSiteKey;
}
