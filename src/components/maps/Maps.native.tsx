import MapView, { Marker, Polyline } from "react-native-maps";
import { StyleSheet } from "react-native";
import { darkColors } from "../../theme";
import type { MapCoordinate, MapViewStyle } from "./types";

export function DeliveryPinMap({ coordinate, onChange, style }: { coordinate: MapCoordinate; onChange: (coordinate: MapCoordinate) => void; style?: MapViewStyle }) {
  return (
    <MapView
      style={[styles.map, style]}
      initialRegion={{ ...coordinate, latitudeDelta: 0.025, longitudeDelta: 0.025 }}
      onPress={(event) => onChange(event.nativeEvent.coordinate)}
      onRegionChangeComplete={(region) => onChange({ latitude: region.latitude, longitude: region.longitude })}
    >
      <Marker coordinate={coordinate} draggable onDragEnd={(event) => onChange(event.nativeEvent.coordinate)} />
    </MapView>
  );
}

export function RiderTrackingMap({ coordinate, route = [], style }: { coordinate: MapCoordinate; route?: MapCoordinate[]; style?: MapViewStyle }) {
  return (
    <MapView
      style={[styles.map, style]}
      initialRegion={{ ...coordinate, latitudeDelta: 0.08, longitudeDelta: 0.08 }}
      region={{ ...coordinate, latitudeDelta: 0.08, longitudeDelta: 0.08 }}
      scrollEnabled={false}
      zoomEnabled={false}
    >
      <Marker coordinate={coordinate} title="Rider location" />
      {route.length > 1 ? <Polyline coordinates={route} strokeWidth={4} strokeColor={darkColors.primary} /> : null}
    </MapView>
  );
}

const styles = StyleSheet.create({ map: { flex: 1, overflow: "hidden" } });
