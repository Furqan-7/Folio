"use client";
import Link from "next/link";
import { useId, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { btn } from "../site/ui";
import { inputClass } from "./styles";

export { inputClass };

export function Field({
  label,
  error,
  hint,
  aside,
  ...input
}: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string; hint?: string; aside?: ReactNode }) {
  const id = useId();
  const [show, setShow] = useState(false);
  const isPassword = input.type === "password";
  const note = error ?? hint;
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between">
        <label htmlFor={id} className="text-[12.5px] font-medium tracking-[-0.01em] text-[#d6d6d6]">
          {label}
        </label>
        {aside}
      </div>
      <div className="relative">
        <input
          id={id}
          {...input}
          type={isPassword && show ? "text" : input.type}
          aria-invalid={error ? true : undefined}
          aria-describedby={note ? `${id}-note` : undefined}
          className={`${inputClass} ${isPassword ? "pr-[64px]" : ""}`}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-[5px] px-2 py-1 font-mono text-[10.5px] text-[#7a7a7a] hover:text-white"
            aria-label={show ? "Hide password" : "Show password"}
          >
            {show ? "hide" : "show"}
          </button>
        )}
      </div>
      {note && (
        <p id={`${id}-note`} className={`mt-2 font-mono text-[11px] ${error ? "text-[#d58a8a]" : "text-[#666]"}`}>
          {note}
        </p>
      )}
    </div>
  );
}

export function FormAlert({ children, tone = "error" }: { children: ReactNode; tone?: "error" | "ok" }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`rounded-[7px] border px-3 py-2.5 text-[12.5px] leading-5 ${
        tone === "error" ? "border-[#4a2a2a] bg-[#1a1313] text-[#e3a9a9]" : "border-[#2b2b2b] bg-[#141414] text-[#d6d6d6]"
      }`}
    >
      {children}
    </div>
  );
}

export function SubmitButton({ busy, children, className = "" }: { busy: boolean; children: ReactNode; className?: string }) {
  return (
    <button type="submit" disabled={busy} className={`${btn.primary} w-full ${className}`}>
      {busy ? "One moment…" : children}
    </button>
  );
}

export function GoogleButton({ next, label }: { next?: string; label: string }) {
  const href = `/api/auth/google${next ? `?next=${encodeURIComponent(next)}` : ""}`;
  return (
    // A plain link: the API answers with a redirect to Google.
    <a href={href} className={`${btn.secondary} w-full gap-2.5`}>
      <svg width="15" height="15" viewBox="0 0 48 48" aria-hidden>
        <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
        <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
        <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
        <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
      </svg>
      {label}
    </a>
  );
}

export function OrRule() {
  return (
    <div className="my-6 flex items-center gap-3 font-mono text-[10.5px] text-[#555]" aria-hidden>
      <span className="h-px flex-1 bg-[#222]" />
      or with email
      <span className="h-px flex-1 bg-[#222]" />
    </div>
  );
}

export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="text-[#e8e8e8] underline decoration-[#444] underline-offset-[3px] hover:text-white hover:decoration-[#888]">
      {children}
    </Link>
  );
}
