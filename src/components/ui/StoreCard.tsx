import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { StyleProp, ViewStyle } from "react-native";
import { darkColors, radius, spacing, typography } from "../../theme";
import type { StoreInfo } from "../../features/stores/data";
import { cloudinaryCardUrl } from "../../features/stores/imageUrls";

const imagePlaceholder = "LEHV6nWB2yk8pyo0adR*.7kCMdnj";

type StoreCardProps = { store: StoreInfo; onPress: () => void; variant?: "grid" | "compact"; style?: StyleProp<ViewStyle> };

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join("").toUpperCase() || "G";
}

export function StoreCard({ store, onPress, variant = "grid", style }: StoreCardProps) {
  const bannerUrl = cloudinaryCardUrl(store.coverImageUrl, spacing.storeCardBannerImageWidth);
  const bannerSource = bannerUrl ? { uri: bannerUrl } : store.cover;
  const logoUrl = cloudinaryCardUrl(store.logoUrl, spacing.storeCardLogoImageWidth);
  const logoSource = logoUrl ? { uri: logoUrl } : store.logo;
  return <Pressable accessibilityLabel={`Open ${store.name}`} accessibilityRole="button" onPress={onPress} style={[styles.card, style]}>
    <View style={[styles.banner, variant === "compact" ? styles.compactBanner : styles.gridBanner]}>
      <LinearGradient colors={[darkColors.primary, darkColors.dark]} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      {bannerSource ? <Image cachePolicy="disk" contentFit="cover" placeholder={imagePlaceholder} placeholderContentFit="cover" recyclingKey={store.coverImageUrl || store.id} source={bannerSource} style={StyleSheet.absoluteFill} /> : null}
      <LinearGradient colors={[darkColors.storeTransparent, darkColors.overlay]} end={{ x: 0.5, y: 1 }} style={StyleSheet.absoluteFill} />
      {store.isOpen === false ? <View style={styles.closedFlag}><Text style={styles.closedFlagText}>Closed</Text></View> : null}
    </View>
    <View style={styles.identity}>
      <View style={styles.logoFrame}>
        {logoSource ? <Image cachePolicy="disk" contentFit="cover" placeholder={imagePlaceholder} placeholderContentFit="cover" recyclingKey={store.logoUrl || store.id} source={logoSource} style={styles.logo} /> : <LinearGradient colors={[darkColors.primary, darkColors.dark]} style={styles.logoFallback}><Text style={styles.logoText}>{initials(store.name)}</Text></LinearGradient>}
      </View>
      <View style={styles.copy}>
        <Text numberOfLines={1} style={styles.name}>{store.name}</Text>
        <Text numberOfLines={1} style={styles.category}>{store.category}</Text>
      </View>
      {store.rating ? <Text style={styles.rating}>{store.rating}</Text> : null}
    </View>
  </Pressable>;
}

const styles = StyleSheet.create({
  card: { minWidth: 0 },
  banner: { width: "100%", overflow: "hidden", borderRadius: radius.card, backgroundColor: darkColors.dark },
  compactBanner: { height: spacing.exploreStoreImageHeight },
  gridBanner: { aspectRatio: spacing.homeStoreImageAspectRatio },
  closedFlag: { position: "absolute", top: spacing.xs, right: spacing.xs, paddingHorizontal: spacing.xs, paddingVertical: spacing.xxs, borderRadius: radius.round, backgroundColor: darkColors.overlay },
  closedFlagText: { ...typography.tabLabel, color: darkColors.white },
  identity: { zIndex: 1, flexDirection: "row", alignItems: "flex-end", gap: spacing.xs, marginTop: -spacing.storeCardLogoOverlap, paddingHorizontal: spacing.xs },
  logoFrame: { width: spacing.storeCardLogoSize, height: spacing.storeCardLogoSize, overflow: "hidden", borderWidth: spacing.profileBorderWidth, borderColor: darkColors.white, borderRadius: radius.md, backgroundColor: darkColors.storeSurface },
  logo: { width: "100%", height: "100%" },
  logoFallback: { flex: 1, alignItems: "center", justifyContent: "center" },
  logoText: { ...typography.storeCaption, color: darkColors.white, fontFamily: "Poppins_700Bold", fontWeight: "700" },
  copy: { flex: 1, minWidth: 0, paddingBottom: spacing.xxs },
  name: { ...typography.storeCaption, color: darkColors.text, fontFamily: "Poppins_700Bold", fontWeight: "700" },
  category: { ...typography.tabLabel, color: darkColors.mutedText },
  rating: { ...typography.tabLabel, paddingBottom: spacing.xxs, color: darkColors.warning },
});
