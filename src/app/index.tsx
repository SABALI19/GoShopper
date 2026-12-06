import { useEffect, useState } from "react";
import { useRouter } from "expo-router";
import { useAuth } from "@/features/auth/AuthProvider";
import { StatusBar } from "expo-status-bar";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import { GoShopperBag } from "../components/GoShopperBag";
import { lightColors, radius, spacing, typography } from "../theme";

const splashDurationMs = 1500;

export default function SplashScreen() {
  const { isLoaded, isSignedIn, user } = useAuth();
  const role = user?.role;
  const destination = !isLoaded || !isSignedIn
    ? "/(auth)/login"
    : role === "supermarket" && user?.approvalStatus === "approved"
      ? "/(supermarket)/(tabs)"
      : role === "admin"
        ? "/(admin)"
        : role === "rider" && user?.approvalStatus === "approved"
          ? "/(rider)/(tabs)"
          : role === "supermarket" || role === "rider" ? "/(auth)/login" : "/(customer)/(tabs)";
  return <SplashContent destination={destination} ready={isLoaded} />;
}

function SplashContent({
  destination,
  ready,
}: {
  destination: "/(auth)/login" | "/(customer)/(tabs)" | "/(supermarket)/(tabs)" | "/(admin)" | "/(rider)/(tabs)";
  ready: boolean;
}) {
  const router = useRouter();
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!ready) return;

    progress.setValue(0);
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: splashDurationMs,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    animation.start();
    const timer = setTimeout(() => {
      router.replace(destination as never);
    }, splashDurationMs);

    return () => {
      clearTimeout(timer);
      animation.stop();
    };
  }, [destination, progress, ready, router]);

  if (!ready) return null;

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <View style={styles.brand}>
        <GoShopperBag size={100} />
        <Text style={styles.brandName}>Go-Shopper</Text>
        <Text style={styles.subheading}>
          Shop from your favorite stores - delivered to your doorstep
        </Text>
      </View>
      <View accessibilityLabel="Loading app" accessibilityRole="progressbar" style={styles.progressTrack}>
        <Animated.View style={[styles.progressFill, { width: progress.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }) }]} />
      </View>
      <Text style={styles.loadingLabel}>Loading....</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: lightColors.primary,
  },
  brand: {
    position: "absolute",
    top: `${spacing.splashBrandTopPercent}%`,
    alignItems: "center",
    width: "100%",
    paddingHorizontal: spacing.lg,
  },
  brandName: {
    ...typography.brandName,
    marginTop: spacing.md,
    color: lightColors.white,
    textAlign: "center",
  },
  subheading: {
    ...typography.subheading,
    marginTop: spacing.splashSubtitleTop,
    color: lightColors.white,
    textAlign: "center",
  },
  progressTrack: {
    position: "absolute",
    left: spacing.progressTrackInset,
    right: spacing.progressTrackInset,
    bottom: `${spacing.progressBottomPercent}%`,
    height: spacing.progressTrackHeight,
    overflow: "hidden",
    borderRadius: radius.progress,
    justifyContent: "center",
    backgroundColor: lightColors.peach,
  },
  progressFill: {
    height: "100%",
    borderRadius: radius.progress,
    backgroundColor: lightColors.white,
  },
  loadingLabel: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: `${spacing.splashLoadingBottomPercent}%`,
    ...typography.loadingLabel,
    color: lightColors.white,
    textAlign: "center",
  },
});
