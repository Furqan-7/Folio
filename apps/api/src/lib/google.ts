import { pkceChallenge } from "./crypto";

export interface GoogleProfile {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string;
  picture?: string;
}

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const TOKENINFO_URL = "https://oauth2.googleapis.com/tokeninfo";
const ISSUERS = new Set(["accounts.google.com", "https://accounts.google.com"]);

export function googleAuthUrl(opts: { clientId: string; redirectUri: string; state: string; verifier: string }) {
  const u = new URL(AUTH_URL);
  u.search = new URLSearchParams({
    client_id: opts.clientId,
    redirect_uri: opts.redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state: opts.state,
    code_challenge: pkceChallenge(opts.verifier),
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return u.toString();
}

function profileFromClaims(claims: Record<string, unknown>): GoogleProfile {
  const email = String(claims.email ?? "").toLowerCase();
  if (!claims.sub || !email) throw new Error("Google did not return an email address.");
  return {
    sub: String(claims.sub),
    email,
    emailVerified: claims.email_verified === true || claims.email_verified === "true",
    name: String(claims.name ?? email.split("@")[0]),
    picture: typeof claims.picture === "string" ? claims.picture : undefined,
  };
}

/**
 * Web flow: swaps the authorization code for tokens. The ID token comes straight from Google over
 * TLS in this exchange, so its claims can be read without checking the signature (per Google's
 * OpenID Connect docs); we still check issuer, audience and expiry.
 */
export async function exchangeGoogleCode(opts: {
  code: string;
  verifier: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}): Promise<GoogleProfile> {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: opts.code,
      code_verifier: opts.verifier,
      client_id: opts.clientId,
      client_secret: opts.clientSecret,
      redirect_uri: opts.redirectUri,
      grant_type: "authorization_code",
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Google token exchange failed (${res.status}).`);
  const body = (await res.json()) as { id_token?: string };
  if (!body.id_token) throw new Error("Google returned no ID token.");
  const payload = body.id_token.split(".")[1];
  if (!payload) throw new Error("Malformed ID token.");
  const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Record<string, unknown>;
  if (!ISSUERS.has(String(claims.iss))) throw new Error("Unexpected ID token issuer.");
  if (claims.aud !== opts.clientId) throw new Error("ID token was issued for another app.");
  if (Number(claims.exp) * 1000 < Date.now()) throw new Error("ID token expired.");
  return profileFromClaims(claims);
}

/**
 * Mobile flow: the app signs in with Google itself and sends us the ID token. Google's tokeninfo
 * endpoint checks the signature and expiry; we check issuer and that it was issued to one of our apps.
 */
export async function verifyGoogleIdToken(idToken: string, allowedClientIds: string[]): Promise<GoogleProfile> {
  const res = await fetch(`${TOKENINFO_URL}?id_token=${encodeURIComponent(idToken)}`, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error("Google rejected the ID token.");
  const claims = (await res.json()) as Record<string, unknown>;
  if (!ISSUERS.has(String(claims.iss))) throw new Error("Unexpected ID token issuer.");
  if (!allowedClientIds.includes(String(claims.aud))) throw new Error("ID token was issued for another app.");
  return profileFromClaims(claims);
}
