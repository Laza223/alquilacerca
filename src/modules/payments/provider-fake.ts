/**
 * Mercado Pago simulado, para desarrollar y probar sin credenciales. Nunca se usa en producción
 * (ver `getPaymentProvider`).
 *
 * Guarda preferencias y pagos en una carpeta (`.tmp/fake-mercadopago`, como los emails de prueba)
 * para que el servidor, las páginas de `/dev/mercadopago` y las pruebas de punta a punta vean lo
 * mismo. Las pruebas de integración usan la versión en memoria. Firma sus avisos de pago con el
 * mismo algoritmo que Mercado Pago, así la ruta real de avisos se ejercita completa.
 */
import { randomInt, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { signManifest, toCents, verifyMercadoPagoSignature } from "./mercadopago";
import {
  PaymentProviderError,
  type CreatePreferenceInput,
  type PaymentProvider,
  type ProviderPayment,
} from "./types";

export type FakePreference = {
  id: string;
  orderId: string;
  title: string;
  amount: number;
  expiresAt: string;
  notificationUrl: string;
  returnUrl: string;
  createdAt: string;
};

type StoredPayment = Omit<ProviderPayment, "approvedAt"> & { approvedAt: string | null };

type FakeState = {
  preferences: Record<string, FakePreference>;
  payments: Record<string, StoredPayment>;
};

export interface FakeStore {
  read(): Promise<FakeState>;
  write(state: FakeState): Promise<void>;
}

const emptyState = (): FakeState => ({ preferences: {}, payments: {} });

export function memoryFakeStore(): FakeStore {
  let state = emptyState();
  return {
    read: async () => structuredClone(state),
    write: async (next) => {
      state = structuredClone(next);
    },
  };
}

export function fileFakeStore(dir: string): FakeStore {
  const file = path.join(dir, "state.json");
  return {
    async read() {
      try {
        return JSON.parse(await readFile(file, "utf8")) as FakeState;
      } catch {
        return emptyState();
      }
    },
    async write(state) {
      await mkdir(dir, { recursive: true });
      const tmp = `${file}.${randomUUID()}.tmp`;
      await writeFile(tmp, JSON.stringify(state, null, 2));
      await rename(tmp, file);
    },
  };
}

export type FakePayOptions = {
  status?: "approved" | "rejected";
  /** Pesos. Por defecto, el monto de la preferencia. */
  amount?: number;
  currency?: string;
  now?: Date;
};

export type FakeNotification = {
  url: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
};

export type FakeProvider = PaymentProvider & {
  readonly kind: "fake";
  readonly secret: string;
  getPreference(preferenceId: string): Promise<FakePreference | null>;
  /** Todos los pagos simulados, del más nuevo al más viejo. */
  listPayments(): Promise<ProviderPayment[]>;
  /** Simula que alguien paga el link. */
  pay(preferenceId: string, options?: FakePayOptions): Promise<ProviderPayment>;
  /** Devolución total (sin monto) o parcial (en pesos). */
  refund(paymentId: string, amount?: number): Promise<ProviderPayment>;
  chargeback(paymentId: string): Promise<ProviderPayment>;
  /** Arma un aviso de pago firmado como los de Mercado Pago. */
  notification(paymentId: string, options?: { action?: string; now?: Date }): FakeNotification;
  /** Hace fallar la próxima creación de link (para probar el error de Mercado Pago). */
  failNextCreate(): void;
};

export function createFakeProvider(config: {
  store: FakeStore;
  secret: string;
  siteUrl: string;
}): FakeProvider {
  const { store, secret, siteUrl } = config;
  let failNext = false;

  const toPayment = (stored: StoredPayment): ProviderPayment => ({
    ...stored,
    approvedAt: stored.approvedAt ? new Date(stored.approvedAt) : null,
  });

  async function update(
    paymentId: string,
    change: (payment: StoredPayment) => StoredPayment,
  ): Promise<ProviderPayment> {
    const state = await store.read();
    const current = state.payments[paymentId];
    if (!current) throw new Error(`Pago simulado inexistente: ${paymentId}`);
    const next = change(current);
    state.payments[paymentId] = next;
    await store.write(state);
    return toPayment(next);
  }

  return {
    kind: "fake",
    secret,

    async createPreference(input: CreatePreferenceInput) {
      if (failNext) {
        failNext = false;
        throw new PaymentProviderError("Mercado Pago simulado: error al crear el link");
      }
      const id = `fake-pref-${randomUUID()}`;
      const state = await store.read();
      state.preferences[id] = {
        id,
        orderId: input.orderId,
        title: input.title,
        amount: input.amount,
        expiresAt: input.expiresAt.toISOString(),
        notificationUrl: input.notificationUrl,
        returnUrl: input.returnUrl,
        createdAt: input.now.toISOString(),
      };
      await store.write(state);
      const checkoutUrl = new URL("/dev/mercadopago/checkout", siteUrl);
      checkoutUrl.searchParams.set("pref", id);
      return { preferenceId: id, checkoutUrl: checkoutUrl.toString() };
    },

    async getPayment(paymentId) {
      const state = await store.read();
      const stored = state.payments[paymentId];
      return stored ? toPayment(stored) : null;
    },

    async searchPayments(externalReference) {
      const state = await store.read();
      return Object.values(state.payments)
        .filter((payment) => payment.externalReference === externalReference)
        .map(toPayment);
    },

    verifyWebhook(input) {
      return verifyMercadoPagoSignature(input, secret);
    },

    async getPreference(preferenceId) {
      const state = await store.read();
      return state.preferences[preferenceId] ?? null;
    },

    async listPayments() {
      const state = await store.read();
      return Object.values(state.payments).reverse().map(toPayment);
    },

    async pay(preferenceId, options = {}) {
      const state = await store.read();
      const preference = state.preferences[preferenceId];
      if (!preference) throw new Error(`Link simulado inexistente: ${preferenceId}`);
      const now = options.now ?? new Date();
      if (new Date(preference.expiresAt) <= now) {
        throw new PaymentProviderError("El link de pago venció");
      }
      const status = options.status ?? "approved";
      const id = String(randomInt(100_000_000, 999_999_999));
      const payment: StoredPayment = {
        id,
        status,
        statusDetail: status === "approved" ? "accredited" : "cc_rejected_other_reason",
        externalReference: preference.orderId,
        amountCents: toCents(options.amount ?? preference.amount),
        currency: options.currency ?? "ARS",
        approvedAt: status === "approved" ? now.toISOString() : null,
        refundedCents: 0,
      };
      state.payments[id] = payment;
      await store.write(state);
      return toPayment(payment);
    },

    async refund(paymentId, amount) {
      return update(paymentId, (payment) => {
        const refundedCents = amount === undefined ? payment.amountCents : toCents(amount);
        const total = refundedCents >= payment.amountCents;
        return {
          ...payment,
          status: total ? "refunded" : payment.status,
          statusDetail: total ? "refunded" : "partially_refunded",
          refundedCents: Math.min(refundedCents, payment.amountCents),
        };
      });
    },

    async chargeback(paymentId) {
      return update(paymentId, (payment) => ({
        ...payment,
        status: "charged_back",
        statusDetail: "settled",
      }));
    },

    notification(paymentId, options = {}) {
      const now = options.now ?? new Date();
      const ts = String(Math.floor(now.getTime() / 1000));
      const requestId = randomUUID();
      const url = new URL("/api/webhooks/mercadopago", siteUrl);
      url.searchParams.set("data.id", paymentId);
      url.searchParams.set("type", "payment");
      return {
        url: url.toString(),
        headers: {
          "content-type": "application/json",
          "x-request-id": requestId,
          "x-signature": `ts=${ts},v1=${signManifest(secret, paymentId, requestId, ts)}`,
        },
        body: {
          id: randomInt(100_000_000, 999_999_999),
          live_mode: false,
          type: "payment",
          date_created: now.toISOString(),
          api_version: "v1",
          action: options.action ?? "payment.updated",
          data: { id: paymentId },
        },
      };
    },

    failNextCreate() {
      failNext = true;
    },
  };
}
