/**
 * Qué datos puede juntar y mandar Sentry. Lo usan el servidor (`src/instrumentation.ts`) y el
 * navegador (`src/lib/sentry-client.ts`). Sin esto, el SDK adjunta cuerpo, cookies y cabeceras.
 */
import type * as Sentry from "@sentry/nextjs";
import { redactDeep, redactText } from "./redact";

type SentryOptions = NonNullable<Parameters<typeof Sentry.init>[0]>;

export const sentryPrivacyOptions = {
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpBodies: [],
    httpHeaders: { request: false, response: false },
    urlQueryParams: false,
    databaseQueryData: false,
    stackFrameVariables: false,
  },
  // Lo que se escribe en la consola puede traer cualquier dato: no viaja con los errores.
  beforeBreadcrumb: (breadcrumb) => (breadcrumb.category === "console" ? null : breadcrumb),
  // Errores, con sus rastros (breadcrumbs). `urlQueryParams` no alcanza: Next.js anota la dirección
  // con su consulta en datos que Sentry no filtra.
  beforeSend: (event) => redactDeep(event, { dropQueries: true }),
  // Tiempos de carga. Desde Sentry 11 se mandan sueltos y no pasan por `beforeSendTransaction`.
  beforeSendSpan: (span) => redactDeep(span, { dropQueries: true }),
  integrations: [
    {
      // La cabecera de cada envío repite el nombre del pedido y no pasa por los filtros de arriba.
      name: "RedactSamplingContext",
      setup(client) {
        client.on("createDsc", (dsc) => {
          if (dsc.transaction) dsc.transaction = redactText(dsc.transaction);
        });
      },
    },
  ],
} satisfies Pick<
  SentryOptions,
  "dataCollection" | "beforeBreadcrumb" | "beforeSend" | "beforeSendSpan" | "integrations"
>;
