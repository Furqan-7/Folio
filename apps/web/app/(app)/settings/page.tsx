import type { Metadata } from "next";
import Link from "next/link";
import { PLAN_LIMITS, type AudioSettings, type DownloadSettings, type NotificationSettings, type PrivacySettings, type ReaderSettings } from "@folio/shared";
import { SectionHeading } from "../../components/site/ui";
import { apiGet, requireMe } from "../../lib/server";
import { AudioDefaults, DangerZone, PasswordSettings, PrivacySettingsForm, ProfileSettings, ReadingSettings } from "./AccountForms";
import { DownloadsSettings, HabitSettings, NotificationsSettings } from "./SettingsForms";

export const metadata: Metadata = { title: "Settings", robots: { index: false } };

const SECTIONS = [
  ["profile", "Profile"],
  ["password", "Password"],
  ["habits", "Reading habit"],
  ["notifications", "Notifications"],
  ["reading", "Reading"],
  ["listening", "Listening"],
  ["downloads", "Downloads"],
  ["privacy", "Privacy"],
  ["delete", "Delete account"],
] as const;

export default async function SettingsPage() {
  const me = await requireMe("/settings");
  const [prefs, privacy, genres] = await Promise.all([
    apiGet<{ reader: ReaderSettings; audio: AudioSettings; notifications: NotificationSettings; downloads: DownloadSettings; timezone: string; dailyGoalMinutes: number | null }>("/me/preferences"),
    apiGet<{ privacy: PrivacySettings }>("/me/privacy"),
    apiGet<{ genres: { id: number; name: string }[] }>("/genres"),
  ]);
  const data = prefs.data;
  if (!data || !privacy.data) throw new Error("Settings failed to load");
  return (
    <div className="grid gap-12 lg:grid-cols-[180px_1fr]">
      <nav aria-label="Settings sections" className="hidden lg:block">
        <ul className="sticky top-28 space-y-2.5">
          {SECTIONS.map(([id, label]) => (
            <li key={id}>
              <Link href={`#${id}`} className="text-[13px] text-[#8a8a8a] hover:text-white">
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className="max-w-[720px]">
        <SectionHeading as="h1" title="Settings." sub="Your profile, and how Folio helps you read." />
        <div className="mt-12 space-y-14">
          <ProfileSettings me={me} genres={genres.data?.genres ?? []} />
          <PasswordSettings hasPassword={me.hasPassword} />
          <HabitSettings timezone={data.timezone} dailyGoalMinutes={data.dailyGoalMinutes} />
          <NotificationsSettings initial={data.notifications} emailVerified={me.emailVerified} />
          <ReadingSettings initial={data.reader} />
          <AudioDefaults initial={data.audio} premium={me.plan === "premium"} />
          <DownloadsSettings initial={data.downloads} limit={PLAN_LIMITS[me.plan].downloadBooks} />
          <PrivacySettingsForm initial={privacy.data.privacy} isPublic={me.isProfilePublic} />
          <DangerZone email={me.email} hasPassword={me.hasPassword} />
        </div>
      </div>
    </div>
  );
}
