import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import type * as React from "react";
import { render, toPlainText } from "react-email";
import { Resend } from "resend";
import type { Database } from "@/db/client";
import { emailLog } from "@/db/schema";
import { randomToken } from "@/lib/hash";

export type EmailTemplate =
  | "login_code"
  | "draft_resume"
  | "draft_reminder"
  | "review_started"
  | "review_approved"
  | "listing_rejected"
  | "withdrawal_resolved"
  | "admin_review_needed"
  | "listing_hidden"
  | "rented_checkin"
  | "alert_match"
  | "listing_published"
  | "listing_expired"
  | "withdrawal_received"
  | "cancellation_received"
  | "cancellation_resolved"
  | "admin_payment_issue"
  | "listing_renewed"
  | "featured_activated"
  | "expiry_reminder";

export type EmailTransportConfig =
  | { kind: "resend"; apiKey: string; from: string }
  | { kind: "console"; from: string }
  | { kind: "file"; dir: string; from: string };

export type SendEmailInput = {
  template: EmailTemplate;
  to: string;
  subject: string;
  react: React.ReactElement;
  /** Para recordatorios: junto con `occurrenceKey` impide mandar dos veces lo mismo. */
  entityId?: string;
  occurrenceKey?: string;
};

export type SendEmailResult = { ok: true; id: string } | { ok: false; error: string };

async function deliver(
  transport: EmailTransportConfig,
  input: SendEmailInput,
): Promise<SendEmailResult> {
  const html = await render(input.react);
  const text = toPlainText(html);

  if (transport.kind === "resend") {
    const resend = new Resend(transport.apiKey);
    const { data, error } = await resend.emails.send({
      from: transport.from,
      to: input.to,
      subject: input.subject,
      html,
      text,
    });
    return error ? { ok: false, error: error.message } : { ok: true, id: data?.id ?? "" };
  }
  if (transport.kind === "file") {
    const id = `${Date.now()}-${randomToken(6)}`;
    await mkdir(transport.dir, { recursive: true });
    await writeFile(
      path.join(transport.dir, `${id}.json`),
      JSON.stringify({
        id,
        template: input.template,
        to: input.to,
        subject: input.subject,
        text,
        html,
      }),
    );
    return { ok: true, id };
  }
  console.info(`[email ${input.template}] para ${input.to}: ${input.subject}\n${text}`);
  return { ok: true, id: `console-${randomToken(6)}` };
}

/**
 * Manda un email y lo deja en `email_log`.
 * En local y en pruebas, `file` guarda el email en una carpeta y `console` lo muestra.
 */
export async function sendEmail(
  db: Database,
  transport: EmailTransportConfig,
  input: SendEmailInput,
): Promise<SendEmailResult> {
  const result = await deliver(transport, input);
  await db.insert(emailLog).values({
    template: input.template,
    entityId: input.entityId ?? null,
    occurrenceKey: input.occurrenceKey ?? null,
    toEmail: input.to,
    providerMessageId: result.ok ? result.id : null,
    sentAt: result.ok ? new Date() : null,
    error: result.ok ? null : result.error,
  });
  return result;
}

export type SendOnceResult = SendEmailResult | { ok: false; error: "already_sent" };

/**
 * Manda un email una sola vez por (`template`, `entityId`, `occurrenceKey`). Primero reserva la
 * fila de `email_log` (la restricción única decide quién gana si dos procesos corren a la vez) y
 * recién después manda. Si el envío falla, libera la reserva para que el próximo intento reintente.
 */
export async function sendEmailOnce(
  db: Database,
  transport: EmailTransportConfig,
  input: SendEmailInput & { entityId: string; occurrenceKey: string },
): Promise<SendOnceResult> {
  const [reserved] = await db
    .insert(emailLog)
    .values({
      template: input.template,
      entityId: input.entityId,
      occurrenceKey: input.occurrenceKey,
      toEmail: input.to,
    })
    .onConflictDoNothing()
    .returning({ id: emailLog.id });
  if (!reserved) return { ok: false, error: "already_sent" };

  let result: SendEmailResult;
  try {
    result = await deliver(transport, input);
  } catch (error) {
    result = { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
  if (result.ok) {
    await db
      .update(emailLog)
      .set({ providerMessageId: result.id, sentAt: new Date() })
      .where(eq(emailLog.id, reserved.id));
  } else {
    await db.delete(emailLog).where(eq(emailLog.id, reserved.id));
  }
  return result;
}
