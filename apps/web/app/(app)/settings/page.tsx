import type { Metadata } from "next";
import { PLAN_LIMITS, type DownloadSettings, type NotificationSettings } from "@folio/shared";
import { SectionHeading } from "../../components/site/ui";
import { apiGet, requireMe } from "../../lib/server";
import { DownloadsSettings, HabitSettings, NotificationsSettings } from "./SettingsForms";

export const metadata: Metadata = { title: "Settings", robots: { index: false } };

export default async function SettingsPage() {
  const me = await requireMe("/settings");
  const { data } = await apiGet<{ notifications: NotificationSettings; downloads: DownloadSettings; timezone: string; dailyGoalMinutes: number | null }>("/me/preferences");
  if (!data) throw new Error("Settings failed to load");
  return (
    <div className="max-w-[720px]">
      <SectionHeading as="h1" title="Settings." sub="How Folio helps you keep reading." />
      <div className="mt-12 space-y-14">
        <HabitSettings timezone={data.timezone} dailyGoalMinutes={data.dailyGoalMinutes} />
        <NotificationsSettings initial={data.notifications} emailVerified={me.emailVerified} />
        <DownloadsSettings initial={data.downloads} limit={PLAN_LIMITS[me.plan].downloadBooks} />
      </div>
    </div>
  );
}
