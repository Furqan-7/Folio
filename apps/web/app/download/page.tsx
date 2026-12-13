import type { Metadata } from "next";
import QRCode from "qrcode";
import { Band, PageHero, PageShell } from "../components/site/PageShell";
import { ButtonLink, Check, Pill } from "../components/site/ui";

export const metadata: Metadata = {
  title: "Download the app",
  description: "Folio for Android and iOS: the same account, books, place and streak as the web.",
};

// Store links come from the environment once the apps are published. Until then the page says so.
export const revalidate = 3600;

const STORES = [
  { id: "android", name: "Google Play", platform: "Android", url: process.env.PLAY_STORE_URL || null },
  { id: "ios", name: "App Store", platform: "iPhone and iPad", url: process.env.APP_STORE_URL || null },
] as const;

const FEATURES = [
  "Sign in with email or Google, on the same account as the web",
  "Your shelves, place in each book and highlights, kept in step",
  "Narration with lock-screen controls, or your phone's own voice",
  "Download books to read and listen with no connection, on Wi-Fi only by default",
  "Your streak, heatmap, goals and badges",
  "A daily reminder and streak alert as push notifications, if you want them",
  "Friends, public profiles, book clubs, challenges and your year in books",
];

async function qr(url: string) {
  return QRCode.toString(url, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#0f0f0f", light: "#ffffff" } });
}

export default async function DownloadPage() {
  const stores = await Promise.all(STORES.map(async (s) => ({ ...s, svg: s.url ? await qr(s.url) : null })));
  const live = stores.some((s) => s.url);

  return (
    <PageShell>
      <PageHero
        eyebrow="Download"
        title="Folio in your pocket."
        sub={live ? "On Android and iOS." : "Coming to Android and iOS."}
        lead={
          live
            ? "The same account, books, place and streak as the web. Scan a code with your phone's camera, or tap a store link."
            : "The Android and iOS apps are built and in testing, but not in the stores yet. When they are, the links and codes will appear on this page. Until then Folio works in any browser."
        }
      />

      <div className="mt-[80px] grid gap-5 md:grid-cols-2">
        {stores.map((s) => (
          <div key={s.id} className="flex items-center gap-6 rounded-[10px] border border-[#232323] bg-[#141414] p-6 shadow-[0_20px_60px_-20px_rgba(0,0,0,0.8)]">
            {s.svg ? (
              <div
                role="img"
                aria-label={`QR code for Folio on ${s.name}`}
                className="size-[112px] shrink-0 rounded-[7px] bg-white p-2.5 [&>svg]:size-full"
                dangerouslySetInnerHTML={{ __html: s.svg }}
              />
            ) : (
              <div className="flex size-[112px] shrink-0 items-center justify-center rounded-[7px] border border-dashed border-[#3a3a3a] text-center font-mono text-[10.5px] leading-4 text-[#5f5f5f]">
                QR code
                <br />
                at launch
              </div>
            )}
            <div className="min-w-0">
              <p className="font-mono text-[11px] text-[#666]">{s.platform}</p>
              <p className="mt-1 text-[17px] font-medium tracking-[-0.03em] text-white">{s.name}</p>
              <div className="mt-4">
                {s.url ? (
                  <a href={s.url} className="inline-flex h-[36px] items-center justify-center rounded-[7px] border border-white/70 bg-[linear-gradient(180deg,#ffffff_0%,#f1f1f1_40%,#d2d2d2_100%)] px-[16px] text-[11.5px] font-semibold tracking-[-0.01em] text-[#161616] shadow-[0_2px_10px_rgba(0,0,0,0.55),inset_0_-1px_0_rgba(0,0,0,0.12)] hover:brightness-105">
                    Get it on {s.name}
                  </a>
                ) : (
                  <Pill state="off">Not in the store yet</Pill>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      <Band title="What's in the app." sub="Everything you read with.">
        <ul className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          {FEATURES.map((f) => (
            <li key={f} className="flex gap-3 text-[14px] leading-[22px] text-[#bcbcbc]">
              <span className="mt-0.5">
                <Check />
              </span>
              {f}
            </li>
          ))}
        </ul>
        <p className="mt-8 text-[13px] leading-5 text-[#8a8a8a]">
          Some things are on the web only for now: starting a book club or a challenge, sending in a book and Premium billing.
        </p>
      </Band>

      <Band title="Reading on the web." sub="Nothing to install.">
        <p className="text-[14px] leading-[22px] text-[#a8a8a8]">
          Folio works in any modern browser on a phone, tablet or computer. You can download up to the books your plan allows for reading and listening
          offline, and your place and streak carry over to the apps when they arrive.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <ButtonLink href="/signup" variant="primary">
            Start reading free
          </ButtonLink>
          <ButtonLink href="/help/offline-reading" variant="secondary">
            How offline reading works
          </ButtonLink>
        </div>
      </Band>
    </PageShell>
  );
}
