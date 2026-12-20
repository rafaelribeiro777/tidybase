import { db } from "./db";

export function emailConfigured() {
  return !!(process.env.SMTP_HOST && process.env.SMTP_FROM);
}

type Attachment = { filename: string; content: Buffer | Uint8Array; contentType?: string };

/**
 * Sends an email when SMTP is configured. Otherwise the message is stored in the
 * outbox with status NOT_CONFIGURED — it is never reported as delivered.
 */
export async function sendEmail(opts: {
  companyId: string;
  to: string;
  subject: string;
  text: string;
  /** Stored in the outbox instead of `text` when the message contains a secret link. */
  logText?: string;
  replyTo?: string | null;
  fromName?: string;
  attachments?: Attachment[];
  relatedType?: string;
  relatedId?: string;
}): Promise<"SENT" | "NOT_CONFIGURED" | "FAILED"> {
  let status: "SENT" | "NOT_CONFIGURED" | "FAILED" = "NOT_CONFIGURED";
  let error: string | undefined;
  if (emailConfigured()) {
    try {
      const nodemailer = await import("nodemailer");
      const transport = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: Number(process.env.SMTP_PORT) === 465,
        auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
      });
      await transport.sendMail({
        // An address object, so nodemailer quotes the display name (a company name can hold any character).
        from: opts.fromName ? { name: opts.fromName, address: process.env.SMTP_FROM! } : process.env.SMTP_FROM,
        to: opts.to,
        replyTo: opts.replyTo || undefined,
        subject: opts.subject,
        text: opts.text,
        attachments: opts.attachments?.map((a) => ({ ...a, content: Buffer.from(a.content) })),
      });
      status = "SENT";
    } catch (e) {
      status = "FAILED";
      error = e instanceof Error ? e.message : String(e);
    }
  }
  await db.emailLog.create({
    data: {
      companyId: opts.companyId,
      to: opts.to,
      subject: opts.subject,
      body: opts.logText ?? opts.text,
      status,
      error,
      relatedType: opts.relatedType,
      relatedId: opts.relatedId,
    },
  });
  return status;
}

/** Maps an email status to the i18n key of the notification shown to the owner. */
export function emailStatusMessage(status: "SENT" | "NOT_CONFIGURED" | "FAILED") {
  return status === "SENT" ? "email.statusSent" : status === "FAILED" ? "email.statusFailed" : "email.statusNotConfigured";
}

/** Action result for an email attempt: success only when actually delivered to the mail server. */
export function emailResult(status: "SENT" | "NOT_CONFIGURED" | "FAILED") {
  return {
    ok: status !== "FAILED",
    message: emailStatusMessage(status),
    tone: status === "SENT" ? ("success" as const) : status === "FAILED" ? ("error" as const) : ("info" as const),
  };
}
