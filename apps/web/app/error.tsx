"use client";
import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { StatusPage } from "./components/status/StatusPage";
import { btn } from "./components/site/ui";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
    Sentry.captureException(error);
  }, [error]);
  const digest = typeof error === "object" && error && "digest" in error ? String((error as { digest?: string }).digest ?? "") : "";
  return (
    <StatusPage word="oops" title="Something went wrong." sub="It’s on our side, not yours.">
      <p className="max-w-[440px] text-[15px] leading-[23px] tracking-[-0.01em] text-[#bcbcbc]">
        Try again in a moment. If it keeps happening, the page may be broken; your reading progress is safe.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <button type="button" onClick={() => retry()} className={btn.primary}>
          Try again
        </button>
        <a href="/" className={btn.secondary}>
          Back to home
        </a>
      </div>
      {digest && <p className="mt-6 font-mono text-[11px] text-[#555]">Error reference: {digest}</p>}
    </StatusPage>
  );
}
