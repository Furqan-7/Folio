import nodemailer from "nodemailer";

export interface Mail {
  to: string;
  subject: string;
  text: string;
  /** Where replies go, when not the sender address. */
  replyTo?: string;
}

export interface Mailer {
  send(mail: Mail): Promise<void>;
}

/** SMTP when SMTP_URL is set; otherwise prints the email to the log (development). */
export function createMailer(opts: { smtpUrl: string; from: string; log: (msg: string) => void }): Mailer {
  if (!opts.smtpUrl) {
    return {
      async send(mail) {
        opts.log(`\n── email (not sent: SMTP_URL is empty) ──\nTo: ${mail.to}${mail.replyTo ? `\nReply-To: ${mail.replyTo}` : ""}\nSubject: ${mail.subject}\n\n${mail.text}\n──`);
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

/** Collects emails in memory. Used by tests. */
export function memoryMailer(): Mailer & { sent: Mail[] } {
  const sent: Mail[] = [];
  return {
    sent,
    async send(mail) {
      sent.push(mail);
    },
  };
}

export const emails = {
  verify(name: string, link: string): Omit<Mail, "to"> {
    return {
      subject: "Confirm your email for Folio",
      text: `Hi ${name},\n\nConfirm your email address to finish setting up your Folio account:\n\n${link}\n\nThe link works for 24 hours. If you did not sign up, you can ignore this email.\n\nFolio`,
    };
  },
  reset(name: string, link: string): Omit<Mail, "to"> {
    return {
      subject: "Reset your Folio password",
      text: `Hi ${name},\n\nSomeone asked to reset the password for your Folio account. To choose a new one, open:\n\n${link}\n\nThe link works for 1 hour and can be used once. If it was not you, ignore this email: your password stays the same.\n\nFolio`,
    };
  },
};
