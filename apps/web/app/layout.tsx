import type { Metadata, Viewport } from "next";
import { AnalyticsConsent } from "./components/analytics/Consent";
import { HabitToasts } from "./components/habit/HabitToasts";
import { MiniPlayer } from "./components/player/PlayerBar";
import { PlayerProvider } from "./components/player/PlayerProvider";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.WEB_URL ?? "http://localhost:3000"),
  title: { default: "Folio: read the classics, or have them read to you", template: "%s · Folio" },
  description:
    "A library of public domain books with a calm reader, a natural AI voice, short summaries and a daily reading streak.",
  openGraph: { siteName: "Folio", type: "website" },
};

export const viewport: Viewport = {
  colorScheme: "dark",
  themeColor: "#0f0f0f",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#0f0f0f] font-sans antialiased [font-optical-sizing:none]">
        <PlayerProvider>
          {children}
          <MiniPlayer />
          <HabitToasts />
        </PlayerProvider>
        <AnalyticsConsent />
      </body>
    </html>
  );
}
