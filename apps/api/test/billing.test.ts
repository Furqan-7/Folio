import { eq, notifications, payments, subscriptions, users } from "@folio/db";
import { createHmac } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { stripeForm } from "../src/lib/billing";
import { sessionCookie, setup } from "./helpers";

let t: Awaited<ReturnType<typeof setup>>;
let cookie = "";
let userId = "";

const stripeHook = (event: unknown, opts: { secret?: string; at?: number } = {}) => {
  const payload = JSON.stringify(event);
  const ts = opts.at ?? Math.floor(Date.now() / 1000);
  const sig = createHmac("sha256", opts.secret ?? "whsec_test").update(`${ts}.${payload}`).digest("hex");
  return t.app.inject({ method: "POST", url: "/billing/webhooks/stripe", headers: { "content-type": "application/json", "stripe-signature": `t=${ts},v1=${sig}` }, payload });
};
const razorpayHook = (event: unknown, eventId: string) => {
  const payload = JSON.stringify(event);
  const sig = createHmac("sha256", "rzp_whsec").update(payload).digest("hex");
  return t.app.inject({ method: "POST", url: "/billing/webhooks/razorpay", headers: { "content-type": "application/json", "x-razorpay-signature": sig, "x-razorpay-event-id": eventId }, payload });
};
const plan = async () => (await t.db.query.users.findFirst({ where: eq(users.id, userId) }))!.plan;

beforeAll(async () => {
  t = await setup();
  const res = await t.app.inject({ method: "POST", url: "/auth/signup", payload: { name: "Kavya Iyer", email: "kavya@example.com", password: "a good password" } });
  cookie = sessionCookie(res);
  userId = (await t.db.query.users.findFirst({ where: eq(users.email, "kavya@example.com") }))!.id;
});
afterAll(async () => {
  await t.teardown();
});

describe("plans and prices", () => {
  it("shows prices as the providers report them", async () => {
    const res = await t.app.inject({ method: "GET", url: "/billing/plans" });
    expect(res.json()).toEqual({
      providers: { stripe: true, razorpay: true },
      prices: {
        stripe: [
          { interval: "month", amount: 9900, currency: "INR" },
          { interval: "year", amount: 99900, currency: "INR" },
        ],
        razorpay: [
          { interval: "month", amount: 14900, currency: "INR" },
          { interval: "year", amount: 149900, currency: "INR" },
        ],
      },
    });
  });

  it("encodes nested Stripe form fields", () => {
    expect(stripeForm({ line_items: { 0: { price: "p", quantity: 1 } }, mode: "subscription", skip: undefined }).join("&")).toBe(
      "line_items%5B0%5D%5Bprice%5D=p&line_items%5B0%5D%5Bquantity%5D=1&mode=subscription",
    );
  });
});

describe("Stripe", () => {
  it("sends the reader to Stripe Checkout with their id attached", async () => {
    const res = await t.app.inject({ method: "POST", url: "/billing/checkout", headers: { cookie }, payload: { provider: "stripe", interval: "year" } });
    expect(res.statusCode).toBe(200);
    expect(res.json().url).toBe("https://checkout.stripe.test/c/1");
    const call = t.providers.state.calls.find((c) => c.url.endsWith("/checkout/sessions"))!;
    const form = new URLSearchParams(call.body);
    expect(form.get("line_items[0][price]")).toBe("price_y");
    expect(form.get("client_reference_id")).toBe(userId);
    expect(form.get("subscription_data[metadata][userId]")).toBe(userId);
    expect(form.get("customer_email")).toBe("kavya@example.com");
  });

  it("refuses webhooks with a bad or old signature", async () => {
    const event = { id: "evt_bad", type: "customer.subscription.updated", data: { object: { id: "sub_1" } } };
    expect((await stripeHook(event, { secret: "wrong" })).statusCode).toBe(400);
    expect((await stripeHook(event, { at: Math.floor(Date.now() / 1000) - 3600 })).statusCode).toBe(400);
  });

  it("turns on Premium when checkout completes, once per event", async () => {
    t.providers.state.stripe.set("sub_1", {
      id: "sub_1",
      customer: "cus_1",
      status: "active",
      cancel_at_period_end: false,
      metadata: { userId },
      items: { data: [{ price: { id: "price_y", recurring: { interval: "year" } }, current_period_end: 1_900_000_000 }] },
    });
    const event = { id: "evt_1", type: "checkout.session.completed", data: { object: { id: "cs_1", subscription: "sub_1", customer: "cus_1", client_reference_id: userId } } };
    expect((await stripeHook(event)).statusCode).toBe(200);
    expect(await plan()).toBe("premium");
    const dup = await stripeHook(event);
    expect(dup.json()).toEqual({ ok: true, duplicate: true });
    const notes = await t.db.select().from(notifications).where(eq(notifications.userId, userId));
    expect(notes.map((n) => n.title)).toEqual(["Welcome to Premium"]);

    const sub = await t.db.query.subscriptions.findFirst({ where: eq(subscriptions.providerSubscriptionId, "sub_1") });
    expect(sub).toMatchObject({ status: "active", interval: "year", providerCustomerId: "cus_1", cancelAtPeriodEnd: false });
    expect(sub!.currentPeriodEnd?.getTime()).toBe(1_900_000_000_000);
  });

  it("records paid invoices, whichever API version shaped them", async () => {
    await stripeHook({ id: "evt_2", type: "invoice.paid", data: { object: { id: "in_1", customer: "cus_1", parent: { subscription_details: { subscription: "sub_1" } }, amount_paid: 99900, currency: "inr", hosted_invoice_url: "https://invoice.stripe.test/1" } } });
    await stripeHook({ id: "evt_3", type: "invoice.paid", data: { object: { id: "in_2", customer: "cus_1", subscription: "sub_1", amount_paid: 99900, currency: "inr", hosted_invoice_url: null } } });
    const rows = await t.db.select().from(payments).where(eq(payments.userId, userId));
    expect(rows.map((r) => [r.providerPaymentId, r.amount, r.currency, r.description])).toEqual([
      ["in_1", 99900, "INR", "Folio Premium, yearly"],
      ["in_2", 99900, "INR", "Folio Premium, yearly"],
    ]);
    const page = (await t.app.inject({ method: "GET", url: "/me/billing", headers: { cookie } })).json();
    expect(page.plan).toBe("premium");
    expect(page.subscription).toMatchObject({ provider: "stripe", interval: "year", cancelAtPeriodEnd: false, canResume: false, canManageCard: true });
    expect(page.payments).toHaveLength(2);
  });

  it("won't start a second subscription", async () => {
    const res = await t.app.inject({ method: "POST", url: "/billing/checkout", headers: { cookie }, payload: { provider: "razorpay", interval: "month" } });
    expect(res.statusCode).toBe(409);
  });

  it("emails and notifies when a payment fails", async () => {
    const before = t.mailer.sent.length;
    await stripeHook({ id: "evt_4", type: "invoice.payment_failed", data: { object: { id: "in_3", customer: "cus_1", subscription: "sub_1" } } });
    expect(t.mailer.sent.length).toBe(before + 1);
    expect(t.mailer.sent.at(-1)!.subject).toContain("didn't go through");
  });

  it("cancels at period end, resumes, and drops to free when Stripe ends it", async () => {
    expect((await t.app.inject({ method: "POST", url: "/billing/cancel", headers: { cookie } })).statusCode).toBe(200);
    expect(t.providers.state.stripe.get("sub_1")!.cancel_at_period_end).toBe(true);
    expect(await plan()).toBe("premium");
    expect((await t.app.inject({ method: "GET", url: "/me/billing", headers: { cookie } })).json().subscription).toMatchObject({ cancelAtPeriodEnd: true, canResume: true });
    expect((await t.app.inject({ method: "POST", url: "/billing/resume", headers: { cookie } })).statusCode).toBe(200);
    expect(t.providers.state.stripe.get("sub_1")!.cancel_at_period_end).toBe(false);

    t.providers.state.stripe.get("sub_1")!.status = "canceled";
    await stripeHook({ id: "evt_5", type: "customer.subscription.deleted", data: { object: { id: "sub_1", customer: "cus_1" } } });
    expect(await plan()).toBe("free");
    const notes = await t.db.select().from(notifications).where(eq(notifications.userId, userId));
    expect(notes.some((n) => n.title === "Your Premium has ended")).toBe(true);
  });

  it("explains provider outages without charging", async () => {
    t.providers.state.down = true;
    const res = await t.app.inject({ method: "POST", url: "/billing/checkout", headers: { cookie }, payload: { provider: "stripe", interval: "month" } });
    t.providers.state.down = false;
    expect(res.statusCode).toBe(502);
    expect(res.json().error).toContain("Nothing was charged");
  });
});

describe("Razorpay", () => {
  it("creates a subscription, then follows its webhooks", async () => {
    const res = await t.app.inject({ method: "POST", url: "/billing/checkout", headers: { cookie }, payload: { provider: "razorpay", interval: "month" } });
    expect(res.statusCode).toBe(200);
    const url: string = res.json().url;
    const id = url.split("/").pop()!;
    expect(url).toBe(`https://rzp.test/i/${id}`);
    expect(await t.db.query.subscriptions.findFirst({ where: eq(subscriptions.providerSubscriptionId, id) })).toMatchObject({ status: "created", userId });

    const sub = t.providers.state.razorpay.get(id)!;
    Object.assign(sub, { status: "active", current_end: 1_800_000_000, customer_id: "cust_1" });
    const charged = {
      event: "subscription.charged",
      payload: { subscription: { entity: sub }, payment: { entity: { id: "pay_1", amount: 14900, currency: "INR", status: "captured" } } },
    };
    expect((await razorpayHook(charged, "rzp_evt_1")).statusCode).toBe(200);
    expect(await plan()).toBe("premium");
    expect((await t.db.select().from(payments).where(eq(payments.providerPaymentId, "pay_1")))[0]).toMatchObject({ amount: 14900, currency: "INR", provider: "razorpay" });

    // Bad signature.
    const bad = await t.app.inject({ method: "POST", url: "/billing/webhooks/razorpay", headers: { "content-type": "application/json", "x-razorpay-signature": "00" }, payload: JSON.stringify(charged) });
    expect(bad.statusCode).toBe(400);

    // Cancel at cycle end: Razorpay doesn't report it back, so Folio keeps its own flag.
    expect((await t.app.inject({ method: "POST", url: "/billing/cancel", headers: { cookie } })).statusCode).toBe(200);
    await razorpayHook({ event: "subscription.updated", payload: { subscription: { entity: sub } } }, "rzp_evt_2");
    const page = (await t.app.inject({ method: "GET", url: "/me/billing", headers: { cookie } })).json();
    expect(page.subscription).toMatchObject({ provider: "razorpay", cancelAtPeriodEnd: true, canResume: false, canManageCard: false });
    expect((await t.app.inject({ method: "POST", url: "/billing/resume", headers: { cookie } })).statusCode).toBe(400);
  });

  it("cancels the subscription straight away when the account is deleted", async () => {
    const res = await t.app.inject({ method: "DELETE", url: "/me", headers: { cookie }, payload: { confirm: "kavya@example.com", password: "a good password" } });
    expect(res.statusCode).toBe(200);
    const cancels = t.providers.state.calls.filter((c) => c.url.includes("razorpay") && c.url.endsWith("/cancel"));
    expect(JSON.parse(cancels.at(-1)!.body)).toEqual({ cancel_at_cycle_end: 0 });
    expect(await t.db.query.users.findFirst({ where: eq(users.id, userId) })).toBeUndefined();
  });
});
