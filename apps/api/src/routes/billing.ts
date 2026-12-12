import { and, desc, eq, inArray, notify, payments, subscriptions, users, webhookEvents, type Db } from "@folio/db";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { HttpError, requireUser } from "../app";
import { BillingError, ENDED_STATUSES, PREMIUM_STATUSES, type BillingProvider, type Price, type Provider } from "../lib/billing";

const PROVIDERS = ["stripe", "razorpay"] as const;

/** Sets users.plan from the reader's subscriptions: Premium while any of them is live. */
export async function syncPlan(db: Db, userId: string): Promise<"free" | "premium"> {
  const subs = await db.select({ provider: subscriptions.provider, status: subscriptions.status }).from(subscriptions).where(eq(subscriptions.userId, userId));
  const premium = subs.some((s) => (PREMIUM_STATUSES[s.provider as Provider] ?? []).includes(s.status));
  const plan = premium ? "premium" : "free";
  await db.update(users).set({ plan, updatedAt: new Date() }).where(eq(users.id, userId));
  return plan;
}

/**
 * Premium billing: plans and prices as the providers report them, checkout on the provider's own
 * page, cancelling, and the webhooks that keep Folio's record of each subscription current.
 */
export const billingRoutes: FastifyPluginAsync = async (app) => {
  const { db, env, billing, mailer } = app.deps;
  const providerOf = (name: Provider): BillingProvider => {
    const p = billing[name];
    if (!p) throw new HttpError(503, name === "stripe" ? "Card payments aren't set up yet." : "Payments in rupees aren't set up yet.");
    return p;
  };
  const fail = (err: unknown): never => {
    if (err instanceof BillingError) {
      app.log.warn({ err }, "Billing provider error");
      throw new HttpError(502, "The payment provider didn't answer as expected. Nothing was charged. Try again in a moment.");
    }
    throw err;
  };

  /** What each provider charges for Premium. Empty when a provider isn't set up. */
  app.get("/billing/plans", async () => {
    const out: Record<Provider, Price[]> = { stripe: [], razorpay: [] };
    await Promise.all(
      PROVIDERS.map(async (name) => {
        const p = billing[name];
        if (!p) return;
        out[name] = await p.prices().catch((err) => {
          app.log.warn({ err }, `Could not load ${name} prices`);
          return [];
        });
      }),
    );
    return { providers: { stripe: Boolean(billing.stripe), razorpay: Boolean(billing.razorpay) }, prices: out };
  });

  app.get("/me/billing", async (req) => {
    const me = await requireUser(req);
    const [subs, pays] = await Promise.all([
      db.select().from(subscriptions).where(eq(subscriptions.userId, me.id)).orderBy(desc(subscriptions.createdAt)).limit(10),
      db.select().from(payments).where(eq(payments.userId, me.id)).orderBy(desc(payments.createdAt)).limit(36),
    ]);
    const current = subs.find((s) => (PREMIUM_STATUSES[s.provider as Provider] ?? []).includes(s.status)) ?? null;
    return {
      plan: me.plan,
      subscription: current && {
        id: current.id,
        provider: current.provider,
        status: current.status,
        interval: current.interval,
        currentPeriodEnd: current.currentPeriodEnd,
        cancelAtPeriodEnd: current.cancelAtPeriodEnd,
        canResume: current.cancelAtPeriodEnd && Boolean(billing[current.provider as Provider]?.resume),
        canManageCard: Boolean(current.providerCustomerId && billing[current.provider as Provider]?.portal),
      },
      payments: pays.map((p) => ({ id: p.id, provider: p.provider, amount: p.amount, currency: p.currency, status: p.status, description: p.description, invoiceUrl: p.invoiceUrl, createdAt: p.createdAt })),
      providers: { stripe: Boolean(billing.stripe), razorpay: Boolean(billing.razorpay) },
    };
  });

  app.post("/billing/checkout", { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (req) => {
    const me = await requireUser(req);
    const { provider, interval } = z.object({ provider: z.enum(PROVIDERS), interval: z.enum(["month", "year"]) }).parse(req.body);
    const p = providerOf(provider);
    const live = await db.query.subscriptions.findFirst({ where: and(eq(subscriptions.userId, me.id), inArray(subscriptions.status, [...PREMIUM_STATUSES.stripe, ...PREMIUM_STATUSES.razorpay])) });
    if (live) throw new HttpError(409, "You already have Premium. Manage it from your billing page.");
    const known = await db.query.subscriptions.findFirst({ where: and(eq(subscriptions.userId, me.id), eq(subscriptions.provider, provider)), orderBy: desc(subscriptions.createdAt) });
    const res = await p
      .checkout({
        userId: me.id,
        email: me.email,
        interval,
        customerId: known?.providerCustomerId ?? null,
        successUrl: `${env.WEB_URL}/billing?status=success`,
        cancelUrl: `${env.WEB_URL}/pricing?status=cancelled`,
      })
      .catch(fail);
    // Razorpay creates the subscription before payment: keep it so the webhook finds the reader.
    if (res.subscriptionId) {
      await db
        .insert(subscriptions)
        .values({ userId: me.id, provider, providerSubscriptionId: res.subscriptionId, status: "created", interval })
        .onConflictDoNothing();
    }
    return { url: res.url };
  });

  async function current(userId: string) {
    const sub = await db.query.subscriptions.findFirst({
      where: and(eq(subscriptions.userId, userId), inArray(subscriptions.status, [...PREMIUM_STATUSES.stripe, ...PREMIUM_STATUSES.razorpay])),
      orderBy: desc(subscriptions.createdAt),
    });
    if (!sub) throw new HttpError(404, "You don't have a subscription to change.");
    return sub;
  }

  /** Cancels at the end of the paid period: Premium stays until then. */
  app.post("/billing/cancel", async (req) => {
    const me = await requireUser(req);
    const sub = await current(me.id);
    await providerOf(sub.provider as Provider)
      .cancel(sub.providerSubscriptionId, true)
      .catch(fail);
    await db.update(subscriptions).set({ cancelAtPeriodEnd: true, updatedAt: new Date() }).where(eq(subscriptions.id, sub.id));
    return { ok: true };
  });

  app.post("/billing/resume", async (req) => {
    const me = await requireUser(req);
    const sub = await current(me.id);
    const p = providerOf(sub.provider as Provider);
    if (!p.resume) throw new HttpError(400, "This subscription can't be restarted once cancelled. Subscribe again when it ends.");
    await p.resume(sub.providerSubscriptionId).catch(fail);
    await db.update(subscriptions).set({ cancelAtPeriodEnd: false, updatedAt: new Date() }).where(eq(subscriptions.id, sub.id));
    return { ok: true };
  });

  /** The provider's own page for changing the card and seeing receipts (Stripe). */
  app.post("/billing/portal", async (req) => {
    const me = await requireUser(req);
    const sub = await current(me.id);
    const p = providerOf(sub.provider as Provider);
    if (!p.portal || !sub.providerCustomerId) throw new HttpError(400, "Card changes for this subscription are made at the payment provider.");
    return p.portal(sub.providerCustomerId, `${env.WEB_URL}/billing`).catch(fail);
  });

  // ─── Webhooks ─────────────────────────────────────────────────────────────

  await app.register(async (hooks) => {
    // Signatures are over the exact bytes sent, so these routes keep the raw body.
    hooks.removeAllContentTypeParsers();
    hooks.addContentTypeParser("*", { parseAs: "string", bodyLimit: 1024 * 1024 }, (_req, body, done) => done(null, body));

    hooks.post("/billing/webhooks/:provider", async (req, reply) => {
      const { provider } = z.object({ provider: z.enum(PROVIDERS) }).parse(req.params);
      const p = billing[provider];
      if (!p) return reply.code(404).send({ error: "Not set up." });
      const raw = typeof req.body === "string" ? req.body : "";
      if (!p.verify(raw, req.headers)) return reply.code(400).send({ error: "Bad signature." });
      const event = p.parse(raw, req.headers);

      // Each delivery once: providers retry, and may send the same event more than once.
      const [fresh] = await db.insert(webhookEvents).values({ provider, eventId: event.id, type: event.type }).onConflictDoNothing().returning();
      if (!fresh) return { ok: true, duplicate: true };

      try {
        await handle(provider, p, event);
      } catch (err) {
        // Let the provider retry later.
        await db.delete(webhookEvents).where(and(eq(webhookEvents.provider, provider), eq(webhookEvents.eventId, event.id)));
        throw err;
      }
      return { ok: true };
    });
  });

  async function handle(provider: Provider, p: BillingProvider, event: ReturnType<BillingProvider["parse"]>) {
    let userId = event.userId;
    let stored = event.subscriptionId
      ? await db.query.subscriptions.findFirst({ where: and(eq(subscriptions.provider, provider), eq(subscriptions.providerSubscriptionId, event.subscriptionId)) })
      : undefined;

    if (event.subscriptionId) {
      // Fetch the subscription fresh: webhooks can arrive out of order, the provider can't.
      const sub = await p.subscription(event.subscriptionId);
      userId = stored?.userId ?? sub.userId ?? userId;
      if (!userId) {
        app.log.warn({ event: event.type, subscription: event.subscriptionId }, "Subscription with no Folio user");
        return;
      }
      const exists = await db.query.users.findFirst({ where: eq(users.id, userId), columns: { id: true } });
      if (!exists) return; // The account was deleted.
      const wasPremium = stored ? (PREMIUM_STATUSES[provider] ?? []).includes(stored.status) : false;
      const values = {
        userId,
        provider,
        providerSubscriptionId: sub.id,
        providerCustomerId: sub.customerId ?? event.customerId ?? stored?.providerCustomerId ?? null,
        status: sub.status,
        interval: sub.interval,
        currentPeriodEnd: sub.currentPeriodEnd,
        cancelAtPeriodEnd: sub.cancelAtPeriodEnd ?? (ENDED_STATUSES[provider].includes(sub.status) ? false : (stored?.cancelAtPeriodEnd ?? false)),
        updatedAt: new Date(),
      };
      [stored] = await db
        .insert(subscriptions)
        .values(values)
        .onConflictDoUpdate({ target: [subscriptions.provider, subscriptions.providerSubscriptionId], set: values })
        .returning();
      const plan = await syncPlan(db, userId);
      const isPremium = PREMIUM_STATUSES[provider].includes(sub.status);
      if (!wasPremium && isPremium) {
        await notify(db, { userId, kind: "billing", title: "Welcome to Premium", body: "Every voice, every summary and unlimited questions are yours.", url: "/billing", dedupeKey: `premium-start:${sub.id}` });
      } else if (wasPremium && plan === "free") {
        await notify(db, { userId, kind: "billing", title: "Your Premium has ended", body: "You're on the free plan. Your books, notes and streak are all still here.", url: "/pricing", dedupeKey: `premium-end:${sub.id}` });
      }
    }

    if (!userId && event.customerId) {
      const byCustomer = await db.query.subscriptions.findFirst({ where: and(eq(subscriptions.provider, provider), eq(subscriptions.providerCustomerId, event.customerId)) });
      userId = byCustomer?.userId ?? null;
    }
    if (!userId) return;

    if (event.payment) {
      await db
        .insert(payments)
        .values({
          userId,
          provider,
          providerPaymentId: event.payment.id,
          amount: event.payment.amount,
          currency: event.payment.currency,
          status: event.payment.status,
          description: event.payment.description ?? `Folio Premium, ${stored?.interval === "year" ? "yearly" : "monthly"}`,
          invoiceUrl: event.payment.invoiceUrl,
        })
        .onConflictDoNothing();
    }
    if (event.paymentFailed) {
      const created = await notify(db, {
        userId,
        kind: "billing",
        title: "A Premium payment didn't go through",
        body: "We'll try again over the next few days. Check your card or UPI mandate to keep Premium.",
        url: "/billing",
        dedupeKey: `payment-failed:${event.id}`,
      });
      const u = await db.query.users.findFirst({ where: eq(users.id, userId) });
      if (created && u) {
        await mailer
          .send({
            to: u.email,
            subject: "Your Folio Premium payment didn't go through",
            text: `Hi ${u.name.split(" ")[0]},\n\nYour latest Folio Premium payment failed. The payment provider will try again over the next few days. To keep Premium, check the card or UPI mandate you pay with:\n\n${env.WEB_URL}/billing\n\nYour books, notes and streak are safe either way.\n\nFolio`,
          })
          .catch((err) => app.log.warn({ err }, "Payment failure email not sent"));
      }
    }
  }
};

/** Stops every live subscription at once, for account deletion. Throws if a provider can't be reached. */
export async function cancelAllSubscriptions(db: Db, billing: { stripe: BillingProvider | null; razorpay: BillingProvider | null }, userId: string) {
  const live = await db
    .select()
    .from(subscriptions)
    .where(and(eq(subscriptions.userId, userId), inArray(subscriptions.status, [...PREMIUM_STATUSES.stripe, ...PREMIUM_STATUSES.razorpay, "created", "authenticated", "incomplete"])));
  for (const s of live) {
    const p = billing[s.provider as Provider];
    if (!p) throw new HttpError(503, "A subscription on this account can't be cancelled right now. Try again later, or contact us.");
    await p.cancel(s.providerSubscriptionId, false).catch((err) => {
      if (err instanceof BillingError && err.status === 400) return; // Already cancelled or never paid.
      throw new HttpError(502, "We couldn't cancel your subscription with the payment provider, so the account wasn't deleted. Try again in a moment.");
    });
  }
}
