import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { api } from "./api";
import { EAS_PROJECT_ID } from "./config";

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

export type PushResult = "registered" | "denied" | "unsupported" | "not_configured";

/**
 * Asks for permission and sends this phone's Expo push token to the API, so reminders and streak
 * alerts reach it. Push needs a real device and an EAS project id.
 */
export async function registerForPush(): Promise<PushResult> {
  if (!Device.isDevice) return "unsupported";
  if (!EAS_PROJECT_ID) return "not_configured";
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("reminders", { name: "Reading reminders", importance: Notifications.AndroidImportance.DEFAULT });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== "granted") return "denied";
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: EAS_PROJECT_ID });
  await api("/me/push-tokens", { body: { token, platform: Platform.OS === "ios" ? "ios" : "android" } });
  return "registered";
}

export async function unregisterPush() {
  if (!Device.isDevice || !EAS_PROJECT_ID) return;
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: EAS_PROJECT_ID }).catch(() => ({ data: null }));
  if (token) await api("/me/push-tokens", { method: "DELETE", body: { token } }).catch(() => undefined);
}
