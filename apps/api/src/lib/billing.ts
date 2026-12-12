import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Premium subscriptions through Stripe (cards, international) and Razorpay (India: UPI, cards,
 * netbanking). Both are reached over their REST APIs; readers pay on the provider's own hosted page,
 * so card details never touch Folio.
 *
 * Prices live at the provider. Folio shows whatever the provider says a plan costs and never makes
 * a number up.
 */

export type Provider = "stripe" | "razorpay";
export type Interval = "month" | "year";

export interface Price {
  interval: Interval;
  /** In the currency's smallest unit (paise, cents). */
  amount: number;
  currency: string;
}

/** A subscription as the provider reports it. */
export interface ProviderSubscription {
  id: string;
  customerId: string | null;
  status: string;
  interval: Interval;
  currentPeriodEnd: Date | null;
  /** null: the provider doesn't report it (Razorpay); Folio keeps its own record. */
  cancelAtPeriodEnd: boolean | null;
  /** The Folio user, from the metadata or notes Folio set at checkout. */
  userId: string | null;
}

export interface ProviderPayment {
  id: string;
  amount: number;
  currency: string;
  status: string;
  description: string | null;
  invoiceUrl: string | null;
}

/** A webhook delivery, reduced to what Folio acts on. */
export interface BillingEvent {
  id: string;
  type: string;
  /** The subscription to fetch fresh from the provider and store. */
  subscriptionId: string | null;
  userId: string | null;
  customerId: string | null;
  payment: ProviderPayment | null;
  paymentFailed: boolean;
}

export interface BillingProvider {
  name: Provider;
  prices(): Promise<Price[]>;
  checkout(a: { userId: string; email: string; interval: Interval; customerId: string | null; successUrl: string; cancelUrl: string }): Promise<{ url: string; subscriptionId: string | null }>;
  subscription(id: string): Promise<ProviderSubscription>;
  /** atPeriodEnd: keep Premium until the paid period ends. Otherwise stop now. */
  cancel(id: string, atPeriodEnd: boolean): Promise<void>;
  /** Undo a cancel at period end. Not every provider can. */
  resume: ((id: string) => Promise<void>) | null;
  /** A page where the reader updates their card and sees invoices. Not every provider has one. */
  portal: ((customerId: string, returnUrl: string) => Promise<{ url: string }>) | null;
  /** Checks the delivery's signature against the raw body. */
  verify(rawBody: string, headers: Record<string, string | string[] | undefined>): boolean;
  parse(rawBody: string, headers: Record<string, string | string[] | undefined>): BillingEvent;
}

export interface Billing {
  stripe: BillingProvider | null;
  razorpay: BillingProvider | null;
}

/** Statuses under which the reader has Premium. past_due/pending: the provider is still retrying a failed charge. */
export const PREMIUM_STATUSES: Record<Provider, readonly string[]> = {
  stripe: ["active", "trialing", "past_due"],
  razorpay: ["active", "pending"],
};
/** Statuses after which nothing more will happen to the subscription. */
export const ENDED_STATUSES: Record<Provider, readonly string[]> = {
  stripe: ["canceled", "incomplete_expired", "unpaid"],
  razorpay: ["cancelled", "completed", "expired", "halted"],
};

export class BillingError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

type Fetch = typeof fetch;
const header = (h: Record<string, string | string[] | undefined>, name: string) => {
  const v = h[name.toLowerCase()];
  return Array.isArray(v) ? v[0] : v;
};
const safeEqual = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/** A small time-based cache so the pricing page doesn't ask the provider on every visit. */
function cached<T>(ms: number, load: () => Promise<T>): () => Promise<T> {
  let value: { at: number; v: T } | null = null;
  return async () => {
    if (value && Date.now() - value.at < ms) return value.v;
    const v = await load();
    value = { at: Date.now(), v };
    return v;
  };
}

// ─── Stripe ─────────────────────────────────────────────────────────────────

interface StripeConfig {
  secretKey: string;
  webhookSecret: string;
  priceMonthly: string;
  priceYearly: string;
  fetch?: Fetch;
  /** Seconds a webhook signature stays valid. */
  tolerance?: number;
}

/** Stripe's form encoding: nested keys as a[b][c]=v. */
export function stripeForm(data: Record<string, unknown>, prefix = ""): string[] {
  return Object.entries(data).flatMap(([k, v]) => {
    const key = prefix ? `${prefix}[${k}]` : k;
    if (v === undefined || v === null) return [];
    if (typeof v === "object") return stripeForm(v as Record<string, unknown>, key);
    return [`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`];
  });
}

export function createStripe(cfg: StripeConfig): BillingProvider {
  const f = cfg.fetch ?? fetch;
  const tolerance = cfg.tolerance ?? 300;

  async function call<T>(method: "GET" | "POST" | "DELETE", path: string, body?: Record<string, unknown>): Promise<T> {
    const res = await f(`https://api.stripe.com/v1${path}`, {
      method,
      headers: { authorization: `Bearer ${cfg.secretKey}`, ...(body ? { "content-type": "application/x-www-form-urlencoded" } : {}) },
      body: body ? stripeForm(body).join("&") : undefined,
    });
    const json = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
    if (!res.ok) throw new BillingError(`Stripe: ${json.error?.message ?? res.statusText}`, res.status);
    return json;
  }

  interface StripeSub {
    id: string;
    customer: string | null;
    status: string;
    cancel_at_period_end: boolean;
    current_period_end?: number;
    metadata?: Record<string, string>;
    items?: { data: { price: { id: string; recurring?: { interval: string } }; current_period_end?: number }[] };
  }

  const toSub = (s: StripeSub): ProviderSubscription => {
    const item = s.items?.data[0];
    const end = s.current_period_end ?? item?.current_period_end;
    return {
      id: s.id,
      customerId: s.customer,
      status: s.status,
      interval: item?.price.recurring?.interval === "year" || item?.price.id === cfg.priceYearly ? "year" : "month",
      currentPeriodEnd: end ? new Date(end * 1000) : null,
      cancelAtPeriodEnd: s.cancel_at_period_end,
      userId: s.metadata?.userId ?? null,
    };
  };

  return {
    name: "stripe",
    prices: cached(10 * 60_000, async () => {
      const load = async (id: string, interval: Interval): Promise<Price | null> => {
        if (!id) return null;
        const p = await call<{ unit_amount: number | null; currency: string }>("GET", `/prices/${encodeURIComponent(id)}`);
        return p.unit_amount === null ? null : { interval, amount: p.unit_amount, currency: p.currency.toUpperCase() };
      };
      return (await Promise.all([load(cfg.priceMonthly, "month"), load(cfg.priceYearly, "year")])).filter((p): p is Price => p !== null);
    }),
    async checkout(a) {
      const price = a.interval === "year" ? cfg.priceYearly : cfg.priceMonthly;
      if (!price) throw new BillingError("That plan isn't on sale yet.", 400);
      const session = await call<{ url: string }>("POST", "/checkout/sessions", {
        mode: "subscription",
        line_items: { 0: { price, quantity: 1 } },
        success_url: a.successUrl,
        cancel_url: a.cancelUrl,
        client_reference_id: a.userId,
        ...(a.customerId ? { customer: a.customerId } : { customer_email: a.email }),
        subscription_data: { metadata: { userId: a.userId } },
        metadata: { userId: a.userId },
      });
      return { url: session.url, subscriptionId: null };
    },
    async subscription(id) {
      return toSub(await call<StripeSub>("GET", `/subscriptions/${encodeURIComponent(id)}`));
    },
    async cancel(id, atPeriodEnd) {
      if (atPeriodEnd) await call("POST", `/subscriptions/${encodeURIComponent(id)}`, { cancel_at_period_end: "true" });
      else await call("DELETE", `/subscriptions/${encodeURIComponent(id)}`);
    },
    async resume(id) {
      await call("POST", `/subscriptions/${encodeURIComponent(id)}`, { cancel_at_period_end: "false" });
    },
    async portal(customerId, returnUrl) {
      return call<{ url: string }>("POST", "/billing_portal/sessions", { customer: customerId, return_url: returnUrl });
    },
    verify(raw, headers) {
      // Stripe-Signature: t=<unix>,v1=<hex hmac of "t.body">[,v1=...]
      const sig = header(headers, "stripe-signature");
      if (!sig || !cfg.webhookSecret) return false;
      const parts = sig.split(",").map((p) => p.split("=") as [string, string]);
      const t = parts.find(([k]) => k === "t")?.[1];
      if (!t || Math.abs(Date.now() / 1000 - Number(t)) > tolerance) return false;
      const expected = createHmac("sha256", cfg.webhookSecret).update(`${t}.${raw}`).digest("hex");
      return parts.some(([k, v]) => k === "v1" && safeEqual(v, expected));
    },
    parse(raw) {
      const e = JSON.parse(raw) as { id: string; type: string; data: { object: Record<string, unknown> } };
      const o = e.data.object;
      const str = (v: unknown) => (typeof v === "string" ? v : v && typeof v === "object" && "id" in v ? String((v as { id: unknown }).id) : null);
      const meta = (o.metadata ?? {}) as Record<string, string>;
      const base = { id: e.id, type: e.type, subscriptionId: null, userId: meta.userId ?? null, customerId: str(o.customer), payment: null, paymentFailed: false } satisfies BillingEvent;
      if (e.type === "checkout.session.completed") {
        return { ...base, subscriptionId: str(o.subscription), userId: (o.client_reference_id as string | null) ?? base.userId };
      }
      if (e.type.startsWith("customer.subscription.")) return { ...base, subscriptionId: str(o.id) };
      if (e.type === "invoice.paid" || e.type === "invoice.payment_failed") {
        // Older API versions put the subscription on the invoice; newer ones under parent.
        const parent = o.parent as { subscription_details?: { subscription?: unknown } } | undefined;
        const subscriptionId = str(o.subscription) ?? str(parent?.subscription_details?.subscription);
        if (e.type === "invoice.payment_failed") return { ...base, subscriptionId, paymentFailed: true };
        return {
          ...base,
          subscriptionId,
          payment: {
            id: String(o.id),
            amount: Number(o.amount_paid ?? 0),
            currency: String(o.currency ?? "").toUpperCase(),
            status: "paid",
            description: (o.description as string | null) ?? null,
            invoiceUrl: (o.hosted_invoice_url as string | null) ?? null,
          },
        };
      }
      return base;
    },
  };
}

// ─── Razorpay ───────────────────────────────────────────────────────────────

interface RazorpayConfig {
  keyId: string;
  keySecret: string;
  webhookSecret: string;
  planMonthly: string;
  planYearly: string;
  fetch?: Fetch;
}

export function createRazorpay(cfg: RazorpayConfig): BillingProvider {
  const f = cfg.fetch ?? fetch;
  const auth = `Basic ${Buffer.from(`${cfg.keyId}:${cfg.keySecret}`).toString("base64")}`;

  async function call<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
    const res = await f(`https://api.razorpay.com/v1${path}`, {
      method,
      headers: { authorization: auth, ...(body ? { "content-type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = (await res.json().catch(() => ({}))) as T & { error?: { description?: string } };
    if (!res.ok) throw new BillingError(`Razorpay: ${json.error?.description ?? res.statusText}`, res.status);
    return json;
  }

  interface RzpSub {
    id: string;
    plan_id: string;
    status: string;
    customer_id?: string | null;
    current_end?: number | null;
    notes?: Record<string, string> | unknown[];
    short_url?: string;
  }
  const notes = (n: RzpSub["notes"]) => (n && !Array.isArray(n) ? n : {});
  const toSub = (s: RzpSub): ProviderSubscription => ({
    id: s.id,
    customerId: s.customer_id ?? null,
    status: s.status,
    interval: s.plan_id === cfg.planYearly ? "year" : "month",
    currentPeriodEnd: s.current_end ? new Date(s.current_end * 1000) : null,
    cancelAtPeriodEnd: null,
    userId: notes(s.notes).userId ?? null,
  });

  return {
    name: "razorpay",
    prices: cached(10 * 60_000, async () => {
      const load = async (id: string, interval: Interval): Promise<Price | null> => {
        if (!id) return null;
        const p = await call<{ item: { amount: number; currency: string } }>("GET", `/plans/${encodeURIComponent(id)}`);
        return { interval, amount: p.item.amount, currency: p.item.currency.toUpperCase() };
      };
      return (await Promise.all([load(cfg.planMonthly, "month"), load(cfg.planYearly, "year")])).filter((p): p is Price => p !== null);
    }),
    async checkout(a) {
      const plan = a.interval === "year" ? cfg.planYearly : cfg.planMonthly;
      if (!plan) throw new BillingError("That plan isn't on sale yet.", 400);
      // Razorpay needs a number of billing cycles: ten years either way, cancellable any time.
      const sub = await call<RzpSub>("POST", "/subscriptions", {
        plan_id: plan,
        total_count: a.interval === "year" ? 10 : 120,
        quantity: 1,
        customer_notify: 1,
        notes: { userId: a.userId },
      });
      if (!sub.short_url) throw new BillingError("Razorpay didn't return a payment page.", 502);
      return { url: sub.short_url, subscriptionId: sub.id };
    },
    async subscription(id) {
      return toSub(await call<RzpSub>("GET", `/subscriptions/${encodeURIComponent(id)}`));
    },
    async cancel(id, atPeriodEnd) {
      await call("POST", `/subscriptions/${encodeURIComponent(id)}/cancel`, { cancel_at_cycle_end: atPeriodEnd ? 1 : 0 });
    },
    resume: null,
    portal: null,
    verify(raw, headers) {
      const sig = header(headers, "x-razorpay-signature");
      if (!sig || !cfg.webhookSecret) return false;
      return safeEqual(sig, createHmac("sha256", cfg.webhookSecret).update(raw).digest("hex"));
    },
    parse(raw, headers) {
      const e = JSON.parse(raw) as {
        event: string;
        created_at?: number;
        payload: { subscription?: { entity: RzpSub }; payment?: { entity: { id: string; amount: number; currency: string; status: string; description?: string | null } } };
      };
      const sub = e.payload.subscription?.entity;
      const pay = e.payload.payment?.entity;
      // Razorpay sends a unique id per delivery in a header; fall back to the event's own fields.
      const id = header(headers, "x-razorpay-event-id") ?? `${e.event}:${sub?.id ?? pay?.id ?? ""}:${e.created_at ?? ""}`;
      return {
        id,
        type: e.event,
        subscriptionId: sub?.id ?? null,
        userId: sub ? (notes(sub.notes).userId ?? null) : null,
        customerId: sub?.customer_id ?? null,
        payment:
          e.event === "subscription.charged" && pay
            ? { id: pay.id, amount: pay.amount, currency: pay.currency.toUpperCase(), status: pay.status, description: pay.description ?? null, invoiceUrl: null }
            : null,
        paymentFailed: e.event === "subscription.pending" || e.event === "subscription.halted",
      };
    },
  };
}

export function billingFromEnv(env: {
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  STRIPE_PRICE_MONTHLY?: string;
  STRIPE_PRICE_YEARLY?: string;
  RAZORPAY_KEY_ID?: string;
  RAZORPAY_KEY_SECRET?: string;
  RAZORPAY_WEBHOOK_SECRET?: string;
  RAZORPAY_PLAN_MONTHLY?: string;
  RAZORPAY_PLAN_YEARLY?: string;
}): Billing {
  return {
    stripe:
      env.STRIPE_SECRET_KEY && (env.STRIPE_PRICE_MONTHLY || env.STRIPE_PRICE_YEARLY)
        ? createStripe({
            secretKey: env.STRIPE_SECRET_KEY,
            webhookSecret: env.STRIPE_WEBHOOK_SECRET ?? "",
            priceMonthly: env.STRIPE_PRICE_MONTHLY ?? "",
            priceYearly: env.STRIPE_PRICE_YEARLY ?? "",
          })
        : null,
    razorpay:
      env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET && (env.RAZORPAY_PLAN_MONTHLY || env.RAZORPAY_PLAN_YEARLY)
        ? createRazorpay({
            keyId: env.RAZORPAY_KEY_ID,
            keySecret: env.RAZORPAY_KEY_SECRET,
            webhookSecret: env.RAZORPAY_WEBHOOK_SECRET ?? "",
            planMonthly: env.RAZORPAY_PLAN_MONTHLY ?? "",
            planYearly: env.RAZORPAY_PLAN_YEARLY ?? "",
          })
        : null,
  };
}
