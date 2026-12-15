import Constants from "expo-constants";
import * as Crypto from "expo-crypto";
import * as Location from "expo-location";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import * as TaskManager from "expo-task-manager";
import { useEffect } from "react";
import { AppState, Platform } from "react-native";
import { getBackgroundAccessToken } from "../auth/AuthProvider";
import { fetchRiderDeliveries, fetchRiderProfile, fetchRiderTrackingSettings, registerRiderPushToken, updateRiderLocation } from "./api";

const DEVICE_ID_KEY = "gs_rider_dispatch_device_v1";
const RIDER_LOCATION_TASK = "goshopper-rider-delivery-location";
const LOCATION_SETTINGS_KEY = "gs_rider_location_settings_v1";

TaskManager.defineTask(RIDER_LOCATION_TASK, async ({ data, error }) => {
  if (error || !data || Platform.OS === "web") return;
  const token = await getBackgroundAccessToken();
  const batch = (data as { locations?: Location.LocationObject[] }).locations || [];
  const point = batch.at(-1);
  if (!token || !point) return;
  try {
    await updateRiderLocation(token, point.coords.latitude, point.coords.longitude, point.timestamp, point.coords.heading ?? undefined);
  } catch {
    // Location publication is best-effort; the server expires stale positions.
  }
});

export async function prepareRiderDispatchPresence(token: string) {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (permission.status !== "granted") throw new Error("Allow location while using Go-Shopper to receive nearby delivery offers.");
  const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced, mayShowUserSettingsDialog: true });
  const settings = await fetchRiderTrackingSettings(token).catch(() => ({ trackingUpdateIntervalSeconds: 30, trackingUpdateDistanceMeters: 50, riderLocationStalenessSeconds: 120 }));
  await SecureStore.setItemAsync(LOCATION_SETTINGS_KEY, JSON.stringify(settings));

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
      // Push is best-effort; polling remains available if push setup fails.
    }
  }
  return { latitude: position.coords.latitude, longitude: position.coords.longitude, positionTimestamp: position.timestamp, heading: position.coords.heading ?? undefined };
}

export async function startRiderBackgroundTracking() {
  if (Platform.OS === "web") return false;
  const permission = await Location.requestBackgroundPermissionsAsync();
  if (permission.status !== "granted") return false;
  const stored = await SecureStore.getItemAsync(LOCATION_SETTINGS_KEY);
  const settings = stored ? JSON.parse(stored) as { trackingUpdateIntervalSeconds?: number; trackingUpdateDistanceMeters?: number } : {};
  const started = await Location.hasStartedLocationUpdatesAsync(RIDER_LOCATION_TASK).catch(() => false);
  if (started) await Location.stopLocationUpdatesAsync(RIDER_LOCATION_TASK).catch(() => undefined);
  await Location.startLocationUpdatesAsync(RIDER_LOCATION_TASK, {
    accuracy: Location.Accuracy.Balanced,
    timeInterval: Math.max(10, settings.trackingUpdateIntervalSeconds ?? 30) * 1000,
    distanceInterval: settings.trackingUpdateDistanceMeters ?? 50,
    pausesUpdatesAutomatically: true,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: "Go-Shopper delivery tracking",
      notificationBody: "Sharing your location during an active delivery.",
      killServiceOnDestroy: true,
    },
  });
  return true;
}

export async function stopRiderBackgroundTracking() {
  if (Platform.OS === "web") return;
  const started = await Location.hasStartedLocationUpdatesAsync(RIDER_LOCATION_TASK).catch(() => false);
  if (started) await Location.stopLocationUpdatesAsync(RIDER_LOCATION_TASK).catch(() => undefined);
  await SecureStore.deleteItemAsync(LOCATION_SETTINGS_KEY).catch(() => undefined);
}

export function useRiderDispatchPresence(getToken: () => Promise<string | null>) {
  useEffect(() => {
    let mounted = true;
    let busy = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let foreground = AppState.currentState === "active";
    let priorPoint: { latitude: number; longitude: number } | null = null;
    let intervalSeconds = 30;
    let distanceMeters = 50;
    let hadActiveDelivery = false;
    const publish = async () => {
      if (!mounted || busy || !foreground) return;
      busy = true;
      try {
        const token = await getToken();
        if (!token) { await stopRiderBackgroundTracking(); return; }
        const [{ profile }, deliveries, settings] = await Promise.all([fetchRiderProfile(token), fetchRiderDeliveries(token), fetchRiderTrackingSettings(token)]);
        const online = Boolean(profile.isOnline && !profile.isSuspended && profile.approvalStatus === "approved");
        intervalSeconds = Math.max(10, settings.trackingUpdateIntervalSeconds);
        distanceMeters = settings.trackingUpdateDistanceMeters;
        const activeStatuses = new Set(["assigned", "accepted", "arrived_at_pickup", "picked_up", "in_transit"]);
        const hasActive = deliveries.deliveries.some((delivery) => activeStatuses.has(delivery.status));
        if (hadActiveDelivery && !hasActive) await stopRiderBackgroundTracking();
        hadActiveDelivery = hasActive;
        if (!online) { await stopRiderBackgroundTracking(); priorPoint = null; return; }
        const permission = await Location.getForegroundPermissionsAsync();
        if (permission.status !== "granted") return;
        const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        const point = { latitude: position.coords.latitude, longitude: position.coords.longitude };
        if (!priorPoint || distanceBetween(priorPoint, point) >= distanceMeters) {
          await updateRiderLocation(token, point.latitude, point.longitude, position.timestamp, position.coords.heading ?? undefined);
          priorPoint = point;
        }
      } catch {
        // The next foreground tick retries profile, settings and location refresh.
      } finally {
        busy = false;
        if (mounted && foreground) timer = setTimeout(() => void publish(), intervalSeconds * 1000);
      }
    };
    void publish();
    const listener = AppState.addEventListener("change", (state) => {
      foreground = state === "active";
      if (timer) clearTimeout(timer);
      if (!foreground) return;
      void publish();
    });
    return () => {
      mounted = false;
      if (timer) clearTimeout(timer);
      listener.remove();
      void stopRiderBackgroundTracking();
    };
  }, [getToken]);
}

function distanceBetween(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const dLat = radians(b.latitude - a.latitude);
  const dLon = radians(b.longitude - a.longitude);
  const value = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}
