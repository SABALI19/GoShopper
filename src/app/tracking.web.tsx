import Constants from "expo-constants";
import { useEffect, useRef, useState } from "react";
import { fetchPublicDeliveryTracking, type DeliveryTracking } from "../features/orders/api";
import { darkColors, radius, spacing, typography } from "../theme";

type Point = { lat: number; lng: number };
type GoogleMap = { panTo: (point: Point) => void };
type GoogleMarker = { setPosition: (point: Point) => void };
type GooglePolyline = { setPath: (points: Point[]) => void };
type GoogleApi = { maps: { Map: new (element: HTMLElement, options: Record<string, unknown>) => GoogleMap; Marker: new (options: Record<string, unknown>) => GoogleMarker; Polyline: new (options: Record<string, unknown>) => GooglePolyline } };
declare global { interface Window { google?: GoogleApi } }

export default function PublicTrackingWebScreen() {
  const mapElement = useRef<HTMLDivElement>(null);
  const map = useRef<GoogleMap | null>(null);
  const marker = useRef<GoogleMarker | null>(null);
  const route = useRef<GooglePolyline | null>(null);
  const [tracking, setTracking] = useState<DeliveryTracking | null>(null);
  const [error, setError] = useState("");
  const [mapsReady, setMapsReady] = useState(false);
  const webKey = String(Constants.expoConfig?.extra?.googleMapsWebApiKey || "");

  useEffect(() => {
    const meta = document.createElement("meta"); meta.name = "referrer"; meta.content = "no-referrer"; document.head.appendChild(meta);
    const token = new URLSearchParams(window.location.hash.slice(1)).get("t") || "";
    if (!/^[a-f\d]{64}$/i.test(token)) { const timer = setTimeout(() => setError("This tracking link is unavailable."), 0); window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`); return () => { clearTimeout(timer); meta.remove(); }; }
    let active = true; let timer: ReturnType<typeof setInterval> | undefined; let cleanedUrl = false;
    const refresh = async () => {
      try {
        const pending = fetchPublicDeliveryTracking(token);
        if (!cleanedUrl) { window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`); cleanedUrl = true; }
        const result = await pending;
        if (active) { setTracking(result); setError(""); }
      } catch { if (active) setError("This tracking link is unavailable or has expired."); }
    };
    void refresh();
    timer = setInterval(() => { if (document.visibilityState === "visible") void refresh(); }, 8_000);
    return () => { active = false; if (timer) clearInterval(timer); meta.remove(); };
  }, []);

  useEffect(() => {
    if (!tracking?.available) return;
    if (!webKey || window.google || !mapElement.current) {
      if (window.google) { const ready = setTimeout(() => setMapsReady(true), 0); return () => clearTimeout(ready); }
      return;
    }
    let active = true;
    const script = document.createElement("script"); script.async = true; script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(webKey)}`;
    script.onload = () => { if (active) setMapsReady(Boolean(window.google)); };
    script.onerror = () => { if (active) setError("The map could not be loaded."); };
    document.head.appendChild(script);
    return () => { active = false; };
  }, [tracking?.available, webKey]);

  useEffect(() => {
    const position = tracking?.position; const google = window.google;
    if (!mapsReady || !google || !mapElement.current || !position) return;
    const center = { lat: position.latitude, lng: position.longitude };
    if (!map.current) map.current = new google.maps.Map(mapElement.current, { center, zoom: 14, disableDefaultUI: true, zoomControl: true });
    map.current.panTo(center);
    if (!marker.current) marker.current = new google.maps.Marker({ map: map.current, position: center, title: "Rider location" });
    else marker.current.setPosition(center);
    const points = decodePolyline(tracking.routePolyline);
    if (!route.current) route.current = new google.maps.Polyline({ map: map.current, path: points, strokeColor: darkColors.primary, strokeOpacity: 0.9, strokeWeight: 5 });
    else route.current.setPath(points);
  }, [mapsReady, tracking]);

  return <main style={{ minHeight: "100vh", padding: spacing.md, background: darkColors.background, color: darkColors.white, fontFamily: typography.storeBody.fontFamily }}>
    <h1 style={{ color: darkColors.white }}>Delivery tracking</h1>
    {tracking?.available && tracking.position ? <><p>{tracking.approximate ? "Approximate route" : "Live rider location"} · ETA {Math.max(1, Math.round((tracking.etaSeconds || 60) / 60))} min</p><div ref={mapElement} aria-label="Map showing the rider and delivery route" style={{ height: "70vh", minHeight: 320, borderRadius: radius.md }} />{!webKey ? <p>Map display is not configured.</p> : null}</> : error ? <p role="alert">{error}</p> : tracking && !tracking.available ? <p>Live tracking is not available right now.</p> : <p>Loading tracking…</p>}
  </main>;
}

function decodePolyline(value?: string): Point[] {
  if (!value) return [];
  const points: Point[] = []; let index = 0; let latitude = 0; let longitude = 0;
  while (index < value.length) {
    let result = 0; let shift = 0; let byte = 0;
    do { byte = value.charCodeAt(index++) - 63; result |= (byte & 0x1f) << shift; shift += 5; } while (byte >= 0x20 && index < value.length);
    latitude += result & 1 ? ~(result >> 1) : result >> 1; result = 0; shift = 0;
    do { byte = value.charCodeAt(index++) - 63; result |= (byte & 0x1f) << shift; shift += 5; } while (byte >= 0x20 && index < value.length);
    longitude += result & 1 ? ~(result >> 1) : result >> 1;
    points.push({ lat: latitude / 1e5, lng: longitude / 1e5 });
  }
  return points;
}
