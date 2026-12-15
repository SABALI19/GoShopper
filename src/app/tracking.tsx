import { useEffect, useState } from "react";
import { ActivityIndicator, AppState, Platform, StyleSheet, Text, View } from "react-native";
import MapView, { Marker, Polyline } from "react-native-maps";
import { SafeAreaView } from "react-native-safe-area-context";
import { fetchPublicDeliveryTracking, type DeliveryTracking } from "../features/orders/api";
import { darkColors, radius, spacing, typography } from "../theme";

export default function PublicTrackingScreen() {
  const [tracking, setTracking] = useState<DeliveryTracking | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const meta = document.createElement("meta");
    meta.name = "referrer"; meta.content = "no-referrer"; document.head.appendChild(meta);
    const fragment = window.location.hash.replace(/^#/, "");
    const token = new URLSearchParams(fragment).get("t") || "";
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    if (!/^[a-f\d]{64}$/i.test(token)) { const invalidTimer = setTimeout(() => setError("This tracking link is unavailable."), 0); return () => { clearTimeout(invalidTimer); meta.remove(); }; }
    let active = true;
    let timer: ReturnType<typeof setInterval> | undefined;
    const refresh = async () => {
      try { const result = await fetchPublicDeliveryTracking(token); if (active) { setTracking(result); setError(""); } }
      catch { if (active) setError("This tracking link is unavailable or has expired."); }
    };
    const start = () => { if (timer) clearInterval(timer); void refresh(); timer = setInterval(() => { if (AppState.currentState === "active") void refresh(); }, 8_000); };
    start();
    return () => { active = false; if (timer) clearInterval(timer); meta.remove(); };
  }, []);
  const position = tracking?.position;
  const route = decodePolyline(tracking?.routePolyline);
  return <SafeAreaView style={styles.screen}>
    <Text style={styles.title}>Delivery tracking</Text>
    {Platform.OS !== "web" ? <Text style={styles.subtitle}>Open the tracking link in a web browser.</Text> : tracking?.available && position ? <>
      <Text style={styles.subtitle}>{tracking.approximate ? "Approximate location and route" : "Live rider location"}</Text>
      <MapView style={styles.map} initialRegion={{ latitude: position.latitude, longitude: position.longitude, latitudeDelta: 0.08, longitudeDelta: 0.08 }} region={{ latitude: position.latitude, longitude: position.longitude, latitudeDelta: 0.08, longitudeDelta: 0.08 }}>
        <Marker coordinate={{ latitude: position.latitude, longitude: position.longitude }} title="Rider location" />
        {route.length > 1 ? <Polyline coordinates={route} strokeColor={darkColors.primary} strokeWidth={4} /> : null}
      </MapView>
      <Text style={styles.subtitle}>Estimated arrival: {duration(tracking.etaSeconds)}</Text>
      {tracking.freshnessTimestamp ? <Text style={styles.caption}>Location updated {new Date(tracking.freshnessTimestamp).toLocaleTimeString()}</Text> : null}
    </> : error ? <Text accessibilityRole="alert" style={styles.subtitle}>{error}</Text> : tracking && !tracking.available ? <Text style={styles.subtitle}>Live tracking is not available right now.</Text> : <View style={styles.loading}><ActivityIndicator color={darkColors.primary} /><Text style={styles.subtitle}>Loading tracking…</Text></View>}
  </SafeAreaView>;
}

function duration(seconds?: number) { return Number.isSafeInteger(seconds) ? `${Math.max(1, Math.round((seconds || 0) / 60))} min` : "Updating"; }
function decodePolyline(value?: string) {
  if (!value) return [] as { latitude: number; longitude: number }[];
  const points: { latitude: number; longitude: number }[] = []; let index = 0; let latitude = 0; let longitude = 0;
  while (index < value.length) {
    let result = 0; let shift = 0; let byte = 0;
    do { byte = value.charCodeAt(index++) - 63; result |= (byte & 0x1f) << shift; shift += 5; } while (byte >= 0x20 && index < value.length);
    latitude += result & 1 ? ~(result >> 1) : result >> 1; result = 0; shift = 0;
    do { byte = value.charCodeAt(index++) - 63; result |= (byte & 0x1f) << shift; shift += 5; } while (byte >= 0x20 && index < value.length);
    longitude += result & 1 ? ~(result >> 1) : result >> 1;
    points.push({ latitude: latitude / 1e5, longitude: longitude / 1e5 });
  }
  return points;
}
const styles = StyleSheet.create({
  screen: { flex: 1, padding: spacing.md, backgroundColor: darkColors.background, gap: spacing.sm },
  title: { ...typography.storeSection, color: darkColors.white },
  subtitle: { ...typography.storeBody, color: darkColors.white },
  caption: { ...typography.storeCaption, color: darkColors.mutedText },
  map: { flex: 1, minHeight: 300, borderRadius: radius.md, overflow: "hidden" },
  loading: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.sm },
});
