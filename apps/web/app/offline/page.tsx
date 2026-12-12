import type { Metadata } from "next";
import { Suspense } from "react";
import { OfflineReader } from "./OfflineReader";

export const metadata: Metadata = { title: "Downloads", robots: { index: false } };

/**
 * Works with no connection: the service worker serves this page when another one can't load. It is
 * static, so it never needs the API; everything it shows comes from the device.
 */
export default function OfflinePage() {
  return (
    <Suspense>
      <OfflineReader />
    </Suspense>
  );
}
