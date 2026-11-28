import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type * as React from "react";
import { render, toPlainText } from "react-email";
import { Resend } from "resend";
import type { Database } from "@/db/client";
import { emailLog } from "@/db/schema";
import { randomToken } from "@/lib/hash";

export type EmailTemplate = "login_code";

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

/**
 * Manda un email y lo deja en `email_log`.
 * En local y en pruebas, `file` guarda el email en una carpeta y `console` lo muestra.
 */
export async function sendEmail(
  db: Database,
  transport: EmailTransportConfig,
  input: SendEmailInput,
): Promise<SendEmailResult> {
  const html = await render(input.react);
  const text = toPlainText(html);
  let result: SendEmailResult;

  if (transport.kind === "resend") {
    const resend = new Resend(transport.apiKey);
    const { data, error } = await resend.emails.send({
      from: transport.from,
      to: input.to,
      subject: input.subject,
      html,
      text,
    });
    result = error ? { ok: false, error: error.message } : { ok: true, id: data?.id ?? "" };
  } else if (transport.kind === "file") {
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
    result = { ok: true, id };
  } else {
    console.info(`[email ${input.template}] para ${input.to}: ${input.subject}\n${text}`);
    result = { ok: true, id: `console-${randomToken(6)}` };
  }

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
