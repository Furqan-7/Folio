"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { btn } from "./ui";

/**
 * Sign in and Sign up, or a way back into the library for someone already signed in. The public
 * pages are built ahead of time, so this asks once in the browser who is here.
 */
export function NavAccount() {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    let live = true;
    fetch("/api/auth/me", { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { user?: unknown } | null) => live && setSignedIn(Boolean(j?.user)))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  if (signedIn) {
    return (
      <Link href="/library" className={btn.silver}>
        Open library
      </Link>
    );
  }
  return (
    <>
      <Link href="/signin" className={btn.secondary}>
        Sign in
      </Link>
      <Link href="/signup" className={btn.silver}>
        Sign up
      </Link>
    </>
  );
}
