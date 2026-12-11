import type { Metadata } from "next";
import { StatusPage } from "../components/status/StatusPage";

export const metadata: Metadata = { title: "Back soon", robots: { index: false } };

/** Shown for every page while MAINTENANCE_MODE is on (see proxy.ts). */
export default function Maintenance() {
  return (
    <StatusPage word="soon" title="Folio is being tidied up." sub="We’ll be back shortly.">
      <p className="max-w-[460px] text-[15px] leading-[23px] tracking-[-0.01em] text-[#bcbcbc]">
        We’re doing some maintenance. Your books, place and streak are safe, and a day of downtime won’t break your streak.
      </p>
    </StatusPage>
  );
}
