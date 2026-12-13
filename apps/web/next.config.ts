import type { NextConfig } from "next";
import { existsSync } from "node:fs";
import path from "node:path";

// Every app reads the one .env at the repo root.
const rootEnv = path.resolve(process.cwd(), "../../.env");
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const API_URL = process.env.API_URL ?? "http://localhost:4000";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const config: NextConfig = {
  poweredByHeader: false,
  // Don't let `next dev` write AGENTS.md into the app.
  agentRules: false,
  // Book submissions can be up to 50 MB, and every /api request passes through proxy.ts (whose
  // body buffer defaults to 10 MB). A little headroom for the form fields and cover.
  experimental: { agentUpgrade: false, proxyClientMaxBodySize: "60mb" },
  transpilePackages: ["@folio/shared"],
  // The browser only ever talks to this origin. /api/* is proxied to the API, so session cookies
  // are first-party and no CORS is needed.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_URL}/:path*` }];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // The admin preview shows a book's original PDF beside its chapters, in a frame on this site.
      // Later rules win, so this relaxes DENY for that one admin-only route.
      { source: "/api/admin/books/:id/original", headers: [{ key: "X-Frame-Options", value: "SAMEORIGIN" }] },
      // Browsers check for a new service worker on every visit; never let a CDN hold an old one.
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    ];
  },
};

export default config;
