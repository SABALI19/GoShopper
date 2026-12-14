import Constants from "expo-constants";
import * as Crypto from "expo-crypto";
import * as Location from "expo-location";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import { useEffect } from "react";
import { AppState, Platform } from "react-native";
import { fetchRiderProfile, registerRiderPushToken, updateRiderLocation } from "./api";

const DEVICE_ID_KEY = "gs_rider_dispatch_device_v1";

export async function prepareRiderDispatchPresence(token: string) {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (permission.status !== "granted") throw new Error("Allow location while using Go-Shopper to receive nearby delivery offers.");
  const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced, mayShowUserSettingsDialog: true });

  const notificationPermission = await Notifications.getPermissionsAsync();
  const granted = notificationPermission.granted || (await Notifications.requestPermissionsAsync()).granted;
  if (granted && (Platform.OS === "ios" || Platform.OS === "android")) {
    try {
      const projectId = Constants.easConfig?.projectId || Constants.expoConfig?.extra?.eas?.projectId;
      const pushToken = (await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined)).data;
      let deviceId = await SecureStore.getItemAsync(DEVICE_ID_KEY);
      if (!deviceId) {
        deviceId = Crypto.randomUUID();
        await SecureStore.setItemAsync(DEVICE_ID_KEY, deviceId);
      }
      await registerRiderPushToken(token, deviceId, pushToken, Platform.OS);
    } catch {
      // Push is best-effort; offer polling remains available if push setup fails.
    }
  }
  return { latitude: position.coords.latitude, longitude: position.coords.longitude, positionTimestamp: position.timestamp };
}

export function useRiderDispatchPresence(getToken: () => Promise<string | null>) {
  useEffect(() => {
    let mounted = true;
    let busy = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    let foreground = AppState.currentState === "active";
    const publish = async () => {
      if (!mounted || busy || !foreground) return;
      busy = true;
      try {
        const token = await getToken();
        if (!token) return;
        const { profile } = await fetchRiderProfile(token);
        if (!profile.isOnline || profile.isSuspended || profile.approvalStatus !== "approved") return;
        const permission = await Location.getForegroundPermissionsAsync();
        if (permission.status !== "granted") return;
        const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        await updateRiderLocation(token, position.coords.latitude, position.coords.longitude, position.timestamp);
      } catch {
        // Location publication is retried on the next foreground interval.
      } finally {
        busy = false;
      }
    };
    const schedule = () => {
      if (timer) clearInterval(timer);
      timer = foreground ? setInterval(() => void publish(), 30_000) : undefined;
      if (foreground) void publish();
    };
    schedule();
    const listener = AppState.addEventListener("change", (state) => {
      foreground = state === "active";
      schedule();
    });
    return () => {
      mounted = false;
      if (timer) clearInterval(timer);
      listener.remove();
    };
  }, [getToken]);
}
