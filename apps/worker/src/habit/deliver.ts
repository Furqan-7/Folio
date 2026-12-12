import nodemailer from "nodemailer";

/** Pushes to the mobile app through Expo's push service. */
export interface PushMessage {
  to: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

export interface Pusher {
  /** Sends messages; returns tokens Expo says are no longer valid, so they can be deleted. */
  send(messages: PushMessage[]): Promise<{ invalidTokens: string[] }>;
}

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

export function expoPusher(opts: { accessToken?: string; fetch?: typeof fetch } = {}): Pusher {
  const f = opts.fetch ?? fetch;
  return {
    async send(messages) {
      const invalidTokens: string[] = [];
      // Expo takes up to 100 messages a request.
      for (let i = 0; i < messages.length; i += 100) {
        const batch = messages.slice(i, i + 100);
        const res = await f(EXPO_PUSH_URL, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            accept: "application/json",
            ...(opts.accessToken ? { authorization: `Bearer ${opts.accessToken}` } : {}),
          },
          body: JSON.stringify(batch.map((m) => ({ ...m, sound: "default" }))),
        });
        if (!res.ok) throw new Error(`Expo push failed: HTTP ${res.status}`);
        const json = (await res.json()) as { data?: { status: string; details?: { error?: string } }[] };
        json.data?.forEach((ticket, j) => {
          if (ticket.status === "error" && ticket.details?.error === "DeviceNotRegistered") invalidTokens.push(batch[j]!.to);
        });
      }
      return { invalidTokens };
    },
  };
}

export interface Mail {
  to: string;
  subject: string;
  text: string;
}

export interface Mailer {
  send(mail: Mail): Promise<void>;
}

/** SMTP when SMTP_URL is set; otherwise prints the email to the log (development). */
export function createMailer(opts: { smtpUrl: string; from: string }): Mailer {
  if (!opts.smtpUrl) {
    return {
      async send(mail) {
        console.log(`[mail] not sent (SMTP_URL is empty) to=${mail.to} subject=${JSON.stringify(mail.subject)}`);
      },
    };
  }
  const transport = nodemailer.createTransport(opts.smtpUrl);
  return {
    async send(mail) {
      await transport.sendMail({ from: opts.from, ...mail });
    },
  };
}
