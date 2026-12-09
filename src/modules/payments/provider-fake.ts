/**
 * Mercado Pago simulado, para desarrollar y probar sin credenciales. Nunca se usa en producción
 * (ver `getPaymentProvider`).
 *
 * Imita la API de Orders: guarda órdenes con la misma forma que devuelve `GET /v1/orders/{id}` y
 * las lee con `parseOrder`, el mismo traductor que usa el Mercado Pago real. Firma sus avisos con
 * el mismo algoritmo, así la ruta real de avisos se ejercita completa.
 *
 * Las guarda en una carpeta (`.tmp/fake-mercadopago`, como los emails de prueba) para que el
 * servidor, las páginas de `/dev/mercadopago` y las pruebas de punta a punta vean lo mismo. Las
 * pruebas de integración usan la versión en memoria.
 */
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseOrder, signManifest, toCents, verifyMercadoPagoSignature } from "./mercadopago";
import {
  PaymentProviderError,
  type CreateCheckoutInput,
  type PaymentProvider,
  type ProviderPayment,
} from "./types";

/** Lo que una orden de Mercado Pago trae y el sistema lee. */
export type FakeMpOrder = {
  id: string;
  status: string;
  status_detail: string;
  external_reference: string;
  currency: string;
  total_amount: string;
  last_updated_date: string;
  transactions: {
    payments: {
      id: string;
      status: string;
      status_detail: string;
      amount: string;
      paid_amount: string;
    }[];
    refunds: { id: string; transaction_id: string; amount: string; status: string }[];
    chargebacks: { id: string; transaction_id: string; status: string }[];
  };
};

export type FakeCheckout = {
  /** Id de la orden de Mercado Pago simulada. */
  id: string;
  /** El `id` de nuestra orden. */
  orderId: string;
  title: string;
  amount: number;
  expiresAt: string;
  returnUrl: string;
  createdAt: string;
};

type StoredOrder = { checkout: FakeCheckout; mp: FakeMpOrder };

type FakeState = { orders: Record<string, StoredOrder> };

export interface FakeStore {
  read(): Promise<FakeState>;
  write(state: FakeState): Promise<void>;
}

const emptyState = (): FakeState => ({ orders: {} });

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
        const stored = JSON.parse(await readFile(file, "utf8")) as Partial<FakeState>;
        return { orders: stored.orders ?? {} };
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
  /** Pesos. Por defecto, el monto de la orden. */
  amount?: number;
  currency?: string;
  now?: Date;
};

export type FakeNotification = {
  url: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
};

export type FakePayment = ProviderPayment & { mpOrderId: string };

export type FakeProvider = PaymentProvider & {
  readonly kind: "fake";
  readonly secret: string;
  getCheckout(mpOrderId: string): Promise<FakeCheckout | null>;
  /** La orden como la devolvería Mercado Pago. */
  getMpOrder(mpOrderId: string): Promise<FakeMpOrder | null>;
  findPayment(paymentId: string): Promise<FakePayment | null>;
  /** Todos los cobros simulados, del más nuevo al más viejo. */
  listPayments(): Promise<FakePayment[]>;
  /** Simula que alguien paga el link. */
  pay(mpOrderId: string, options?: FakePayOptions): Promise<ProviderPayment>;
  /** Devolución total (sin monto) o parcial (en pesos, se suman). */
  refund(paymentId: string, amount?: number): Promise<ProviderPayment>;
  chargeback(paymentId: string): Promise<ProviderPayment>;
  /** Arma un aviso de orden firmado como los de Mercado Pago. */
  notification(mpOrderId: string, options?: { action?: string; now?: Date }): FakeNotification;
  /** Hace fallar la próxima creación de link (para probar el error de Mercado Pago). */
  failNextCreate(): void;
};

const fakeId = (prefix: "ORD" | "PAY" | "REF" | "CHB") =>
  `${prefix}FAKE${randomUUID().replaceAll("-", "").toUpperCase()}`;

const money = (cents: number) => (cents / 100).toFixed(2);

function translated(mp: FakeMpOrder, paymentId: string): ProviderPayment {
  const payment = parseOrder(mp)?.find((candidate) => candidate.id === paymentId);
  if (!payment) throw new Error(`Pago simulado inexistente: ${paymentId}`);
  return payment;
}

export function createFakeProvider(config: {
  store: FakeStore;
  secret: string;
  siteUrl: string;
}): FakeProvider {
  const { store, secret, siteUrl } = config;
  let failNext = false;

  /** Cambia la orden que tiene ese cobro y devuelve cómo quedó el cobro. */
  async function update(
    paymentId: string,
    change: (mp: FakeMpOrder, payment: FakeMpOrder["transactions"]["payments"][number]) => void,
  ): Promise<ProviderPayment> {
    const state = await store.read();
    for (const { mp } of Object.values(state.orders)) {
      const payment = mp.transactions.payments.find((candidate) => candidate.id === paymentId);
      if (!payment) continue;
      change(mp, payment);
      mp.last_updated_date = new Date().toISOString();
      await store.write(state);
      return translated(mp, paymentId);
    }
    throw new Error(`Pago simulado inexistente: ${paymentId}`);
  }

  async function listPayments(): Promise<FakePayment[]> {
    const state = await store.read();
    return Object.values(state.orders)
      .flatMap(({ mp }) => (parseOrder(mp) ?? []).map((p) => ({ ...p, mpOrderId: mp.id })))
      .reverse();
  }

  return {
    kind: "fake",
    secret,

    async createCheckout(input: CreateCheckoutInput) {
      if (failNext) {
        failNext = false;
        throw new PaymentProviderError("Mercado Pago simulado: error al crear el link");
      }
      const id = fakeId("ORD");
      const state = await store.read();
      state.orders[id] = {
        checkout: {
          id,
          orderId: input.orderId,
          title: input.title,
          amount: input.amount,
          expiresAt: input.expiresAt.toISOString(),
          returnUrl: input.returnUrl,
          createdAt: input.now.toISOString(),
        },
        mp: {
          id,
          status: "created",
          status_detail: "created",
          external_reference: input.orderId,
          currency: "ARS",
          total_amount: money(input.amount * 100),
          last_updated_date: input.now.toISOString(),
          transactions: { payments: [], refunds: [], chargebacks: [] },
        },
      };
      await store.write(state);
      const checkoutUrl = new URL("/dev/mercadopago/checkout", siteUrl);
      checkoutUrl.searchParams.set("order", id);
      return { mpOrderId: id, checkoutUrl: checkoutUrl.toString() };
    },

    async getPayments(mpOrderId) {
      const state = await store.read();
      const stored = state.orders[mpOrderId];
      return stored ? parseOrder(stored.mp) : null;
    },

    verifyWebhook(input) {
      return verifyMercadoPagoSignature(input, secret);
    },

    async getCheckout(mpOrderId) {
      const state = await store.read();
      return state.orders[mpOrderId]?.checkout ?? null;
    },

    async getMpOrder(mpOrderId) {
      const state = await store.read();
      return state.orders[mpOrderId]?.mp ?? null;
    },

    async findPayment(paymentId) {
      return (await listPayments()).find((payment) => payment.id === paymentId) ?? null;
    },

    listPayments,

    async pay(mpOrderId, options = {}) {
      const state = await store.read();
      const stored = state.orders[mpOrderId];
      if (!stored) throw new Error(`Link simulado inexistente: ${mpOrderId}`);
      const { checkout, mp } = stored;
      const now = options.now ?? new Date();
      if (new Date(checkout.expiresAt) <= now) {
        throw new PaymentProviderError("El link de pago venció");
      }
      const approved = (options.status ?? "approved") === "approved";
      const amount = money(toCents(options.amount ?? checkout.amount));
      const id = fakeId("PAY");
      mp.transactions.payments.push({
        id,
        status: approved ? "processed" : "failed",
        status_detail: approved ? "accredited" : "rejected_by_issuer",
        amount,
        paid_amount: approved ? amount : "0.00",
      });
      if (options.currency) mp.currency = options.currency;
      if (approved) {
        mp.status = "processed";
        mp.status_detail = "accredited";
      }
      mp.last_updated_date = now.toISOString();
      await store.write(state);
      return translated(mp, id);
    },

    async refund(paymentId, amount) {
      return update(paymentId, (mp, payment) => {
        const paid = toCents(payment.amount);
        const previous = mp.transactions.refunds
          .filter((refund) => refund.transaction_id === paymentId)
          .reduce((sum, refund) => sum + toCents(refund.amount), 0);
        const cents = amount === undefined ? paid - previous : toCents(amount);
        mp.transactions.refunds.push({
          id: fakeId("REF"),
          transaction_id: paymentId,
          amount: money(cents),
          status: "processed",
        });
        const total = previous + cents >= paid;
        payment.status = total ? "refunded" : "processed";
        payment.status_detail = total ? "refunded" : "partially_refunded";
        mp.status = payment.status;
        mp.status_detail = payment.status_detail;
      });
    },

    async chargeback(paymentId) {
      return update(paymentId, (mp, payment) => {
        mp.transactions.chargebacks.push({
          id: fakeId("CHB"),
          transaction_id: paymentId,
          status: "in_process",
        });
        payment.status = "charged_back";
        payment.status_detail = "in_process";
        mp.status = "charged_back";
        mp.status_detail = "in_process";
      });
    },

    notification(mpOrderId, options = {}) {
      const now = options.now ?? new Date();
      const ts = String(Math.floor(now.getTime() / 1000));
      const requestId = randomUUID();
      const url = new URL("/api/webhooks/mercadopago", siteUrl);
      url.searchParams.set("data.id", mpOrderId);
      url.searchParams.set("type", "order");
      // La documentación pide firmar el id en minúsculas.
      const signature = signManifest(secret, mpOrderId.toLowerCase(), requestId, ts);
      return {
        url: url.toString(),
        headers: {
          "content-type": "application/json",
          "x-request-id": requestId,
          "x-signature": `ts=${ts},v1=${signature}`,
        },
        body: {
          action: options.action ?? "order.processed",
          api_version: "v1",
          application_id: "fake",
          data: { id: mpOrderId },
          date_created: now.toISOString(),
          live_mode: false,
          type: "order",
          user_id: "fake",
        },
      };
    },

    failNextCreate() {
      failNext = true;
    },
  };
}
