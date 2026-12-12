"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** After checkout, checks every few seconds for the provider's confirmation, for up to a minute. */
export function Refresh() {
  const router = useRouter();
  useEffect(() => {
    let n = 0;
    const id = setInterval(() => {
      if (++n > 15) return clearInterval(id);
      router.refresh();
    }, 4000);
    return () => clearInterval(id);
  }, [router]);
  return null;
}
