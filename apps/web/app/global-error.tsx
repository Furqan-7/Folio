"use client";
import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import "./globals.css";

/** Last resort, when the root layout itself fails: no shared components, just the essentials. */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return (
    <html lang="en" className="dark">
      <body className="flex min-h-screen items-center bg-[#0f0f0f] font-sans antialiased">
        <main className="mx-auto max-w-[1144px] px-6">
          <h1 className="text-[44px] font-medium leading-[48px] tracking-[-0.05em]">
            <span className="block text-white">Something went wrong.</span>
            <span className="block text-[#a9a9a9]">It’s on our side, not yours.</span>
          </h1>
          <div className="mt-8 flex gap-3">
            <button
              type="button"
              onClick={() => retry()}
              className="flex h-[36px] items-center rounded-[7px] border border-white/70 bg-[linear-gradient(180deg,#ffffff_0%,#f1f1f1_40%,#d2d2d2_100%)] px-[16px] text-[11.5px] font-semibold text-[#161616]"
            >
              Try again
            </button>
            <a href="/" className="flex h-[36px] items-center rounded-[7px] border border-[#2b2b2b] bg-[#1d1d1d] px-[14px] text-[11.5px] font-semibold text-[#ededed]">
              Back to home
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
