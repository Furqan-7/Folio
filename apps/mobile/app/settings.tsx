import type { NotificationSettings } from "@folio/shared";
import { useEffect, useState } from "react";
import { Switch, View } from "react-native";
import { Screen, Section } from "@/components/Screen";
import { Button, Caption, Card, ErrorNote, Field, Loading, T } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { downloadSettings, saveDownloadSettings, type DownloadSettings } from "@/lib/downloads";
import { registerForPush, type PushResult } from "@/lib/push";
import { color, font } from "@/lib/theme";
import { useApi } from "@/lib/useApi";

function Toggle({ label, help, value, onChange }: { label: string; help?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 6 }}>
      <View style={{ flex: 1 }}>
        <T>{label}</T>
        {help ? <Caption>{help}</Caption> : null}
      </View>
      <Switch accessibilityLabel={label} value={value} onValueChange={onChange} trackColor={{ true: "#a9a9a9", false: "#2b2b2b" }} thumbColor={value ? "#ffffff" : "#8a8a8a"} />
    </View>
  );
}

const PUSH_NOTE: Record<PushResult, string> = {
  registered: "This phone will get reminders.",
  denied: "Notifications are off for Folio in your phone's settings.",
  unsupported: "Push needs a real phone, not a simulator.",
  not_configured: "Push isn't set up in this build of the app yet.",
};

export default function Settings() {
  const prefs = useApi<{ notifications: NotificationSettings; timezone: string }>("/me/preferences/notifications");
  const [n, setN] = useState<NotificationSettings | null>(null);
  const [dl, setDl] = useState<DownloadSettings>(downloadSettings);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [push, setPush] = useState<PushResult | null>(null);

  useEffect(() => {
    if (prefs.data) setN(prefs.data.notifications);
  }, [prefs.data]);

  async function save() {
    if (!n) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await api("/me/preferences/notifications", { method: "PUT", body: n });
      if (n.push) setPush(await registerForPush().catch(() => "not_configured" as const));
      setMessage("Saved.");
    } catch (e) {
      setError(e instanceof ApiError ? (Object.values(e.fields ?? {})[0] ?? e.message) : "That didn't save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen top={false}>
      <Section>
        <T style={{ fontFamily: font.medium, fontSize: 16 }}>Reminders</T>
        {!n ? (
          prefs.error ? <ErrorNote message={prefs.error} /> : <Loading />
        ) : (
          <Card style={{ gap: 8 }}>
            <Toggle label="Daily reminder" value={n.reminderTime !== null} onChange={(v) => setN({ ...n, reminderTime: v ? "20:00" : null })} />
            {n.reminderTime !== null && (
              <Field label="Time" help={`24-hour, in ${prefs.data?.timezone ?? "your time zone"}.`} value={n.reminderTime} onChangeText={(t) => setN({ ...n, reminderTime: t })} keyboardType="numbers-and-punctuation" maxLength={5} />
            )}
            <Toggle label="Streak alerts" help="An evening nudge when your streak is about to end." value={n.streakAlerts} onChange={(v) => setN({ ...n, streakAlerts: v })} />
            <Toggle label="New books" help="When a book you'd like joins the library." value={n.newBookAlerts} onChange={(v) => setN({ ...n, newBookAlerts: v })} />
            <Toggle label="Push to this phone" value={n.push} onChange={(v) => setN({ ...n, push: v })} />
            <Toggle label="Email" value={n.email} onChange={(v) => setN({ ...n, email: v })} />
            <Button label="Save" busy={busy} onPress={() => void save()} />
            {push && <Caption>{PUSH_NOTE[push]}</Caption>}
            {message && <Caption style={{ color: color.text }}>{message}</Caption>}
            <ErrorNote message={error} />
          </Card>
        )}
      </Section>
      <Section>
        <T style={{ fontFamily: font.medium, fontSize: 16 }}>Downloads</T>
        <Card style={{ gap: 8 }}>
          <Toggle
            label="Wi-Fi only"
            value={dl.wifiOnly}
            onChange={(v) => {
              const next = { ...dl, wifiOnly: v };
              setDl(next);
              void saveDownloadSettings(next);
            }}
          />
          <Toggle
            label="Include narration"
            help="Narrated books take much more space."
            value={dl.includeAudio}
            onChange={(v) => {
              const next = { ...dl, includeAudio: v };
              setDl(next);
              void saveDownloadSettings(next);
            }}
          />
        </Card>
      </Section>
    </Screen>
  );
}
