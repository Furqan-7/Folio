import type { Metadata } from "next";
import { SectionHeading } from "../../../components/site/ui";
import type { AppNotification } from "../../../lib/habit";
import { apiGet, requireMe } from "../../../lib/server";
import { NotificationList } from "./NotificationList";

export const metadata: Metadata = { title: "Notifications", robots: { index: false } };

export default async function NotificationsPage() {
  await requireMe("/me/notifications");
  const { data } = await apiGet<{ notifications: AppNotification[]; unread: number }>("/me/notifications?limit=30");
  return (
    <div className="max-w-[680px]">
      <SectionHeading as="h1" title="Notifications." sub="Reminders, badges and new books." />
      <NotificationList initial={data?.notifications ?? []} unread={data?.unread ?? 0} />
    </div>
  );
}
