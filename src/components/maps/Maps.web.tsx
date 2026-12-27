import Constants from "expo-constants";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { darkColors, radius, spacing, typography } from "../../theme";
import type { MapCoordinate, MapViewStyle } from "./types";

type GooglePoint = { lat: number; lng: number };
type GoogleLatLng = { lat: () => number; lng: () => number };
type GoogleMapClick = { latLng?: GoogleLatLng };
type GoogleListener = { remove: () => void };
type GoogleMap = { addListener: (event: string, listener: (event: GoogleMapClick) => void) => GoogleListener; setCenter: (point: GooglePoint) => void };
type GoogleMarker = { addListener: (event: string, listener: () => void) => GoogleListener; setPosition: (point: GooglePoint) => void; setMap: (map: GoogleMap | null) => void };
type GooglePolyline = { setPath: (points: GooglePoint[]) => void; setMap: (map: GoogleMap | null) => void };
type GoogleMapsApi = { maps: { Map: new (element: HTMLElement, options: Record<string, unknown>) => GoogleMap; Marker: new (options: Record<string, unknown>) => GoogleMarker; Polyline: new (options: Record<string, unknown>) => GooglePolyline } };
const webKey = String(Constants.expoConfig?.extra?.googleMapsWebApiKey || "");
let googleMapsLoading: Promise<GoogleMapsApi> | null = null;

function currentGoogleMaps() {
  return (window as unknown as { google?: GoogleMapsApi }).google;
}

function loadGoogleMaps(): Promise<GoogleMapsApi> {
  const loaded = currentGoogleMaps();
  if (loaded) return Promise.resolve(loaded);
  if (!webKey) return Promise.reject(new Error("Map configuration is missing."));
  if (googleMapsLoading) return googleMapsLoading;

  const pending = new Promise<GoogleMapsApi>((resolve, reject) => {
    let script = document.querySelector<HTMLScriptElement>("script[data-goshopper-maps]");
    const onLoad = () => {
      const api = currentGoogleMaps();
      if (api) resolve(api);
      else reject(new Error("Map API was unavailable after loading."));
    };
    const onError = () => reject(new Error("Map API could not be loaded."));
    if (!script) {
      script = document.createElement("script");
      script.dataset.goshopperMaps = "true";
      script.async = true;
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(webKey)}`;
      script.addEventListener("load", onLoad, { once: true });
      script.addEventListener("error", onError, { once: true });
      document.head.appendChild(script);
    } else {
      script.addEventListener("load", onLoad, { once: true });
      script.addEventListener("error", onError, { once: true });
    }
  }).catch((error: unknown) => {
    googleMapsLoading = null;
    throw error;
  });
  googleMapsLoading = pending;
  return pending;
}

function useGoogleMaps() {
  const [api, setApi] = useState<GoogleMapsApi | null>(() => typeof window === "undefined" ? null : currentGoogleMaps() || null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    void loadGoogleMaps().then((loaded) => {
      if (active) setApi(loaded);
    }).catch(() => {
      if (active) setFailed(true);
    });
    return () => { active = false; };
  }, []);
  return { api, failed };
}

export function DeliveryPinMap({ coordinate, onChange, style }: { coordinate: MapCoordinate; onChange: (coordinate: MapCoordinate) => void; style?: MapViewStyle }) {
  const element = useRef<HTMLDivElement>(null);
  const map = useRef<GoogleMap | null>(null);
  const marker = useRef<GoogleMarker | null>(null);
  const listeners = useRef<GoogleListener[]>([]);
  const coordinateRef = useRef(coordinate);
  const onChangeRef = useRef(onChange);
  const { api, failed } = useGoogleMaps();

  useEffect(() => {
    coordinateRef.current = coordinate;
    onChangeRef.current = onChange;
  }, [coordinate, onChange]);

  useEffect(() => {
    if (!api || !element.current) return;
    const center = toGooglePoint(coordinateRef.current);
    const nextMap = new api.maps.Map(element.current, { center, zoom: 15, mapTypeControl: false, streetViewControl: false, fullscreenControl: false });
    const nextMarker = new api.maps.Marker({ map: nextMap, position: center, draggable: true, title: "Delivery destination" });
    listeners.current = [
      nextMap.addListener("click", (event) => {
        if (!event.latLng) return;
        const point = { latitude: event.latLng.lat(), longitude: event.latLng.lng() };
        nextMarker.setPosition(toGooglePoint(point));
        onChangeRef.current(point);
      }),
      nextMarker.addListener("dragend", () => {
        const position = (nextMarker as GoogleMarker & { getPosition?: () => GoogleLatLng | null }).getPosition?.();
        if (position) onChangeRef.current({ latitude: position.lat(), longitude: position.lng() });
      }),
    ];
    map.current = nextMap;
    marker.current = nextMarker;
    return () => {
      listeners.current.forEach((listener) => listener.remove());
      listeners.current = [];
      nextMarker.setMap(null);
      map.current = null;
      marker.current = null;
    };
  }, [api]);

  useEffect(() => {
    const point = toGooglePoint(coordinate);
    marker.current?.setPosition(point);
    map.current?.setCenter(point);
  }, [coordinate]);

  if (!api || failed) return <CoordinateFallback coordinate={coordinate} onChange={onChange} style={style} />;
  return <View style={[styles.mapShell, style]}><div ref={element} aria-label="Choose the delivery destination on the map" style={{ width: "100%", height: "100%", minHeight: spacing.xxl * 5, borderRadius: radius.md }} /></View>;
}

export function RiderTrackingMap({ coordinate, route = [], style }: { coordinate: MapCoordinate; route?: MapCoordinate[]; style?: MapViewStyle }) {
  const element = useRef<HTMLDivElement>(null);
  const map = useRef<GoogleMap | null>(null);
  const marker = useRef<GoogleMarker | null>(null);
  const line = useRef<GooglePolyline | null>(null);
  const coordinateRef = useRef(coordinate);
  const routeRef = useRef(route);
  const { api, failed } = useGoogleMaps();

  useEffect(() => {
    coordinateRef.current = coordinate;
    routeRef.current = route;
  }, [coordinate, route]);

  useEffect(() => {
    if (!api || !element.current) return;
    const center = toGooglePoint(coordinateRef.current);
    map.current = new api.maps.Map(element.current, { center, zoom: 14, disableDefaultUI: true, zoomControl: true });
    marker.current = new api.maps.Marker({ map: map.current, position: center, title: "Rider location" });
    line.current = new api.maps.Polyline({ map: map.current, path: routeRef.current.map(toGooglePoint), strokeColor: darkColors.primary, strokeOpacity: 0.9, strokeWeight: 4 });
    return () => {
      marker.current?.setMap(null);
      line.current?.setMap(null);
      map.current = null;
      marker.current = null;
      line.current = null;
    };
  }, [api]);

  useEffect(() => {
    const center = toGooglePoint(coordinate);
    map.current?.setCenter(center);
    marker.current?.setPosition(center);
    line.current?.setPath(route.map(toGooglePoint));
  }, [coordinate, route]);

  if (!api || failed) return <View accessibilityRole="text" style={[styles.mapFallback, style]}><Text style={styles.mapFallbackText}>{webKey ? "Live map is unavailable right now." : "Live map is not configured for web."}</Text></View>;
  return <View style={[styles.mapShell, style]}><div ref={element} aria-label="Map showing the rider and delivery route" style={{ width: "100%", height: "100%", minHeight: spacing.xxl * 5, borderRadius: radius.md }} /></View>;
}

function CoordinateFallback({ coordinate, onChange, style }: { coordinate: MapCoordinate; onChange: (coordinate: MapCoordinate) => void; style?: MapViewStyle }) {
  const [latitude, setLatitude] = useState(String(coordinate.latitude));
  const [longitude, setLongitude] = useState(String(coordinate.longitude));
  const update = (nextLatitude: string, nextLongitude: string) => {
    const lat = Number(nextLatitude);
    const lng = Number(nextLongitude);
    if (nextLatitude.trim() && nextLongitude.trim() && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) onChange({ latitude: lat, longitude: lng });
  };
  return (
    <View style={[styles.coordinateFallback, style]}>
      <Text style={styles.fallbackTitle}>Map preview unavailable</Text>
      <Text style={styles.fallbackText}>Enter the destination coordinates to set the delivery pin.</Text>
      <View style={styles.coordinateFields}>
        <View style={styles.coordinateField}><Text style={styles.coordinateLabel}>Latitude</Text><TextInput accessibilityLabel="Delivery latitude" keyboardType="decimal-pad" value={latitude} onChangeText={(value) => { setLatitude(value); update(value, longitude); }} style={styles.coordinateInput} /></View>
        <View style={styles.coordinateField}><Text style={styles.coordinateLabel}>Longitude</Text><TextInput accessibilityLabel="Delivery longitude" keyboardType="decimal-pad" value={longitude} onChangeText={(value) => { setLongitude(value); update(latitude, value); }} style={styles.coordinateInput} /></View>
      </View>
    </View>
  );
}

function toGooglePoint(coordinate: MapCoordinate): GooglePoint {
  return { lat: coordinate.latitude, lng: coordinate.longitude };
}

const styles = StyleSheet.create({
  mapShell: { minHeight: spacing.xxl * 5, overflow: "hidden", borderRadius: radius.md },
  coordinateFallback: { minHeight: spacing.xxl * 5, justifyContent: "center", gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: darkColors.border, backgroundColor: darkColors.surface },
  fallbackTitle: { ...typography.storeSection, color: darkColors.white },
  fallbackText: { ...typography.storeCaption, color: darkColors.mutedText },
  coordinateFields: { flexDirection: "row", gap: spacing.sm },
  coordinateField: { flex: 1, gap: spacing.xxs },
  coordinateLabel: { ...typography.storeCaption, color: darkColors.mutedText },
  coordinateInput: { ...typography.input, minHeight: spacing.buttonHeight, paddingHorizontal: spacing.sm, borderRadius: radius.input, borderWidth: 1, borderColor: darkColors.border, color: darkColors.white, backgroundColor: darkColors.background },
  mapFallback: { alignItems: "center", justifyContent: "center", padding: spacing.md, borderRadius: radius.md, backgroundColor: darkColors.surface },
  mapFallbackText: { ...typography.storeCaption, color: darkColors.mutedText, textAlign: "center" },
});
