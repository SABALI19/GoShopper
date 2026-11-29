import { useEffect } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { darkColors, spacing, typography } from "../theme";

export default function PaymentResultRoute() {
  const router = useRouter();
  const { orderReference } = useLocalSearchParams<{ orderReference?: string }>();
  useEffect(() => {
    if (typeof orderReference === "string" && /^[A-Za-z0-9-]{1,80}$/.test(orderReference)) {
      router.replace({ pathname: "/(customer)/payment", params: { orderId: orderReference } });
    } else {
      router.replace("/(customer)/(tabs)/orders");
    }
  }, [orderReference, router]);
  return <View style={styles.screen}><ActivityIndicator color={darkColors.primary} /><Text style={styles.text}>Checking payment status…</Text></View>;
}

const styles = StyleSheet.create({ screen: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.sm, backgroundColor: darkColors.background }, text: { ...typography.storeBody, color: darkColors.mutedText } });
