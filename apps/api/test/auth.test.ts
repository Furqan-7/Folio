import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { upsertGoogleUser } from "../src/routes/auth";
import { sessionCookie, setup, tokenFromEmail } from "./helpers";

let t: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => {
  t = await setup();
});
afterAll(async () => {
  await t.teardown();
});

const asha = { name: "Asha Rao", email: "Asha@Example.com", password: "correct horse battery" };

describe("email sign up and sign in", () => {
  let cookie = "";

  it("signs up, sets a session cookie and sends a verification email", async () => {
    const res = await t.app.inject({ method: "POST", url: "/auth/signup", payload: asha });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.user).toMatchObject({ name: "Asha Rao", email: "asha@example.com", emailVerified: false, role: "reader" });
    expect(body.user.passwordHash).toBeUndefined();
    expect(body.token).toBeUndefined();
    cookie = sessionCookie(res);
    const set = res.headers["set-cookie"];
    expect(String(set)).toMatch(/HttpOnly/i);
    expect(String(set)).toMatch(/SameSite=Lax/i);
    expect(t.mailer.sent.at(-1)?.to).toBe("asha@example.com");
    expect(t.mailer.sent.at(-1)?.text).toContain("http://localhost:3000/verify-email?token=");
  });

  it("refuses a second account with the same email", async () => {
    const res = await t.app.inject({ method: "POST", url: "/auth/signup", payload: { ...asha, email: "asha@example.com" } });
    expect(res.statusCode).toBe(409);
    expect(res.json().fields.email).toBeTruthy();
  });

  it("returns field errors for bad input", async () => {
    const res = await t.app.inject({ method: "POST", url: "/auth/signup", payload: { name: "", email: "nope", password: "short" } });
    expect(res.statusCode).toBe(400);
    expect(Object.keys(res.json().fields).sort()).toEqual(["email", "name", "password"]);
  });

  it("knows who is signed in", async () => {
    const me = await t.app.inject({ method: "GET", url: "/auth/me", headers: { cookie } });
    expect(me.json().user.email).toBe("asha@example.com");
    const anon = await t.app.inject({ method: "GET", url: "/auth/me" });
    expect(anon.json().user).toBeNull();
  });

  it("verifies the email once", async () => {
    const token = tokenFromEmail(t.mailer.sent.at(-1)!.text);
    const ok = await t.app.inject({ method: "POST", url: "/auth/verify-email", payload: { token } });
    expect(ok.statusCode).toBe(200);
    const again = await t.app.inject({ method: "POST", url: "/auth/verify-email", payload: { token } });
    expect(again.statusCode).toBe(400);
    const me = await t.app.inject({ method: "GET", url: "/auth/me", headers: { cookie } });
    expect(me.json().user.emailVerified).toBe(true);
  });

  it("signs out and the old cookie stops working", async () => {
    const out = await t.app.inject({ method: "POST", url: "/auth/signout", headers: { cookie } });
    expect(out.statusCode).toBe(200);
    const me = await t.app.inject({ method: "GET", url: "/auth/me", headers: { cookie } });
    expect(me.json().user).toBeNull();
  });

  it("signs in with the right password only", async () => {
    const bad = await t.app.inject({ method: "POST", url: "/auth/signin", payload: { email: "asha@example.com", password: "wrong password" } });
    expect(bad.statusCode).toBe(400);
    const unknown = await t.app.inject({ method: "POST", url: "/auth/signin", payload: { email: "nobody@example.com", password: "whatever1" } });
    expect(unknown.statusCode).toBe(400);
    expect(unknown.json().error).toBe(bad.json().error);
    const ok = await t.app.inject({ method: "POST", url: "/auth/signin", payload: { email: " ASHA@example.com ", password: asha.password } });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().user.email).toBe("asha@example.com");
  });

  it("gives mobile clients a bearer token", async () => {
    const res = await t.app.inject({
      method: "POST",
      url: "/auth/signin",
      headers: { "x-folio-client": "mobile" },
      payload: { email: "asha@example.com", password: asha.password },
    });
    const { token } = res.json();
    expect(token).toBeTypeOf("string");
    const me = await t.app.inject({ method: "GET", url: "/auth/me", headers: { authorization: `Bearer ${token}` } });
    expect(me.json().user.email).toBe("asha@example.com");
  });

  it("refuses cross-site posts", async () => {
    const res = await t.app.inject({
      method: "POST",
      url: "/auth/signin",
      headers: { origin: "https://evil.example" },
      payload: { email: "asha@example.com", password: asha.password },
    });
    expect(res.statusCode).toBe(403);
  });
});

describe("password reset", () => {
  it("answers the same for unknown emails", async () => {
    const before = t.mailer.sent.length;
    const res = await t.app.inject({ method: "POST", url: "/auth/forgot-password", payload: { email: "ghost@example.com" } });
    expect(res.statusCode).toBe(200);
    expect(t.mailer.sent.length).toBe(before);
  });

  it("resets with the emailed link, signs out other devices and signs in", async () => {
    const other = await t.app.inject({ method: "POST", url: "/auth/signin", payload: { email: "asha@example.com", password: asha.password } });
    const otherCookie = sessionCookie(other);

    await t.app.inject({ method: "POST", url: "/auth/forgot-password", payload: { email: "asha@example.com" } });
    const mail = t.mailer.sent.at(-1)!;
    expect(mail.subject).toMatch(/Reset/);
    const token = tokenFromEmail(mail.text);

    const res = await t.app.inject({ method: "POST", url: "/auth/reset-password", payload: { token, password: "a brand new password" } });
    expect(res.statusCode).toBe(200);
    const fresh = sessionCookie(res);

    const old = await t.app.inject({ method: "GET", url: "/auth/me", headers: { cookie: otherCookie } });
    expect(old.json().user).toBeNull();
    const now = await t.app.inject({ method: "GET", url: "/auth/me", headers: { cookie: fresh } });
    expect(now.json().user.email).toBe("asha@example.com");

    const reuse = await t.app.inject({ method: "POST", url: "/auth/reset-password", payload: { token, password: "another password" } });
    expect(reuse.statusCode).toBe(400);
    const oldPw = await t.app.inject({ method: "POST", url: "/auth/signin", payload: { email: "asha@example.com", password: asha.password } });
    expect(oldPw.statusCode).toBe(400);
  });
});

describe("Google accounts", () => {
  it("creates a verified account, then finds it again by Google id", async () => {
    const profile = { sub: "g-123", email: "ravi@example.com", emailVerified: true, name: "Ravi" };
    const a = await upsertGoogleUser(t.db, profile);
    expect(a.emailVerifiedAt).toBeTruthy();
    expect(a.passwordHash).toBeNull();
    const b = await upsertGoogleUser(t.db, { ...profile, email: "ravi.new@example.com" });
    expect(b.id).toBe(a.id);
  });

  it("drops the password of an unverified email account that Google proves belongs to someone else", async () => {
    const squat = await t.app.inject({
      method: "POST",
      url: "/auth/signup",
      payload: { name: "Squatter", email: "meera@example.com", password: "squatter password" },
    });
    const squatCookie = sessionCookie(squat);
    const user = await upsertGoogleUser(t.db, { sub: "g-456", email: "meera@example.com", emailVerified: true, name: "Meera" });
    expect(user.passwordHash).toBeNull();
    expect(user.emailVerifiedAt).toBeTruthy();
    const me = await t.app.inject({ method: "GET", url: "/auth/me", headers: { cookie: squatCookie } });
    expect(me.json().user).toBeNull();
    const signin = await t.app.inject({ method: "POST", url: "/auth/signin", payload: { email: "meera@example.com", password: "squatter password" } });
    expect(signin.statusCode).toBe(400);
  });

  it("refuses unverified Google emails", async () => {
    await expect(upsertGoogleUser(t.db, { sub: "g-789", email: "x@example.com", emailVerified: false, name: "X" })).rejects.toThrow();
  });

  it("redirects to sign in when Google is not configured", async () => {
    const res = await t.app.inject({ method: "GET", url: "/auth/google?next=/admin" });
    expect(res.statusCode).toBe(302);
    expect(res.headers.location).toBe("/signin?error=google_unavailable");
  });

  it("rejects a callback without a matching state", async () => {
    const res = await t.app.inject({ method: "GET", url: "/auth/google/callback?code=abc&state=forged" });
    expect(res.statusCode).toBe(302);
    expect(res.headers.location).toBe("/signin?error=google_failed");
  });
});
