import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Pressable, StyleSheet, Switch, Text, View } from "react-native";
import type { ImageSourcePropType } from "react-native";
import { Icon } from "./Icon";
import { StatusChip } from "./WorkflowComponents";
import { darkColors, radius, spacing, typography } from "../../theme";

export type StoreHeroStore = {
  id: string;
  slug?: string;
  name: string;
  category: string;
  tagline?: string;
  logoUrl?: string;
  coverImageUrl?: string;
  logo?: ImageSourcePropType;
  cover?: ImageSourcePropType;
  isOpen: boolean;
  isSuspended?: boolean;
  isApproved?: boolean;
  approvalStatus?: string;
  openHours?: string;
  rating?: string;
  deals?: string[];
};

type StoreHeroProps = {
  mode: "owner" | "customer";
  store: StoreHeroStore;
  onBack?: () => void;
  onOpenChangeRequested?: (nextOpen: boolean) => void;
  updatingOpen?: boolean;
  onAddBanner?: () => void;
  onAddLogo?: () => void;
};

const imagePlaceholder = "LEHV6nWB2yk8pyo0adR*.7kCMdnj";

function getImageSource(uri: string | undefined, fallback: ImageSourcePropType | undefined) {
  if (uri) return { uri };
  return fallback;
}

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join("").toUpperCase() || "G";
}

function ownerStatus(store: StoreHeroStore) {
  if (store.isSuspended) return { label: "Suspended", tone: "error" as const };
  if (!store.isApproved || store.approvalStatus === "pending") return { label: "Pending approval", tone: "warning" as const };
  return store.isOpen ? { label: "Open", tone: "success" as const } : { label: "Closed", tone: "neutral" as const };
}

export function StoreHero({ mode, store, onBack, onOpenChangeRequested, updatingOpen = false, onAddBanner, onAddLogo }: StoreHeroProps) {
  const bannerSource = getImageSource(store.coverImageUrl, store.cover);
  const logoSource = getImageSource(store.logoUrl, store.logo);
  const acceptingOrdersDisabled = Boolean(store.isSuspended || !store.isApproved);
  const status = ownerStatus(store);

  return <View style={styles.root}>
    <View style={styles.banner}>
      <LinearGradient colors={[darkColors.primary, darkColors.dark]} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      {bannerSource ? <Image
        accessibilityLabel={`${store.name} storefront banner`}
        cachePolicy="memory-disk"
        contentFit="cover"
        placeholder={imagePlaceholder}
        placeholderContentFit="cover"
        recyclingKey={store.coverImageUrl || store.id}
        source={bannerSource}
        style={StyleSheet.absoluteFill}
        transition={spacing.xs}
      /> : null}
      <LinearGradient colors={[darkColors.storeTransparent, darkColors.overlay]} end={{ x: 0.5, y: 1 }} style={StyleSheet.absoluteFill} />
      {mode === "customer" && onBack ? <Pressable accessibilityLabel="Go back" accessibilityRole="button" onPress={onBack} style={styles.backButton}>
        <Icon color={darkColors.white} name="back" size={spacing.lg} />
      </Pressable> : null}
    </View>

    <View style={styles.identityRow}>
      <View style={styles.logoFrame}>
        {logoSource ? <Image
          accessibilityLabel={`${store.name} logo`}
          cachePolicy="memory-disk"
          contentFit="cover"
          placeholder={imagePlaceholder}
          placeholderContentFit="cover"
          recyclingKey={store.logoUrl || store.id}
          source={logoSource}
          style={styles.logoImage}
          transition={spacing.xs}
        /> : <LinearGradient colors={[darkColors.primary, darkColors.dark]} style={styles.logoFallback}>
          <Text style={styles.logoInitials}>{initials(store.name)}</Text>
        </LinearGradient>}
      </View>
      <View style={styles.identityCopy}>
        <Text numberOfLines={2} style={styles.name}>{store.name}</Text>
        <Text numberOfLines={1} style={styles.category}>{store.category}</Text>
        {mode === "owner" ? <StatusChip label={status.label} tone={status.tone} /> : <StatusChip label={store.isOpen ? "Open" : "Closed"} tone={store.isOpen ? "success" : "neutral"} />}
      </View>
    </View>

    {mode === "owner" ? <View style={styles.ownerTools}>
      <View style={styles.openControl}>
        <View style={styles.openCopy}>
          <Text style={styles.controlTitle}>Accepting orders</Text>
          <Text style={styles.controlHint}>{acceptingOrdersDisabled
            ? store.isSuspended ? "This store is suspended. Contact Go-Shopper support."
              : "This store must be approved before it can accept orders."
            : updatingOpen ? "Updating store availability…" : "Customers can place orders while this is on."}</Text>
        </View>
        <Switch
          accessibilityLabel="Accepting orders"
          accessibilityState={{ disabled: acceptingOrdersDisabled || updatingOpen }}
          disabled={acceptingOrdersDisabled || updatingOpen}
          onValueChange={(value) => onOpenChangeRequested?.(value)}
          thumbColor={store.isOpen ? darkColors.primary : darkColors.mutedText}
          trackColor={{ false: darkColors.border, true: darkColors.primaryTint }}
          value={store.isOpen}
        />
      </View>
      {!store.coverImageUrl && !store.cover ? <View style={styles.missingActions}>
        <Pressable accessibilityRole="button" onPress={onAddBanner} style={styles.missingAction}><Text style={styles.missingActionText}>Add banner</Text></Pressable>
        {!store.logoUrl && !store.logo ? <Pressable accessibilityRole="button" onPress={onAddLogo} style={styles.missingAction}><Text style={styles.missingActionText}>Add logo</Text></Pressable> : null}
      </View> : !store.logoUrl && !store.logo ? <Pressable accessibilityRole="button" onPress={onAddLogo} style={styles.singleMissingAction}><Text style={styles.missingActionText}>Add logo</Text></Pressable> : null}
    </View> : <View style={styles.customerDetails}>
      {store.tagline ? <Text style={styles.tagline}>{store.tagline}</Text> : null}
      <View style={styles.customerMeta}>
        {store.openHours ? <View style={styles.metaItem}><Icon color={darkColors.mutedText} name="clock" size={spacing.md} /><Text style={styles.metaText}>{store.openHours}</Text></View> : null}
        {store.rating ? <View style={styles.metaItem}><Icon color={darkColors.warning} name="star" size={spacing.md} /><Text style={styles.metaText}>{store.rating}</Text></View> : null}
      </View>
      {store.deals?.length ? <View style={styles.dealsSlot}>
        {store.deals.map((deal) => <StatusChip key={deal} label={deal} tone="warning" />)}
      </View> : null}
    </View>}
  </View>;
}

const styles = StyleSheet.create({
  root: { marginBottom: spacing.md },
  banner: { height: spacing.storeHeroBannerHeight, overflow: "hidden", borderRadius: radius.card, backgroundColor: darkColors.dark },
  backButton: { position: "absolute", top: spacing.md, left: spacing.md, width: spacing.xxl, height: spacing.xxl, alignItems: "center", justifyContent: "center", borderRadius: radius.round, borderWidth: spacing.profileBorderWidth, borderColor: darkColors.brandHeaderBorder, backgroundColor: darkColors.brandHeaderSurface },
  identityRow: { zIndex: 1, flexDirection: "row", alignItems: "flex-end", gap: spacing.sm, marginTop: -spacing.storeHeroLogoOverlap, paddingHorizontal: spacing.md },
  logoFrame: { width: spacing.storeHeroLogoSize, height: spacing.storeHeroLogoSize, overflow: "hidden", borderWidth: spacing.profileBorderWidth, borderColor: darkColors.white, borderRadius: radius.md, backgroundColor: darkColors.storeSurface },
  logoImage: { width: "100%", height: "100%" },
  logoFallback: { flex: 1, alignItems: "center", justifyContent: "center" },
  logoInitials: { ...typography.storeTitle, color: darkColors.white },
  identityCopy: { flex: 1, minWidth: 0, paddingBottom: spacing.xxs, gap: spacing.xxs },
  name: { ...typography.storeTitle, color: darkColors.text },
  category: { ...typography.storeCaption, color: darkColors.mutedText },
  ownerTools: { gap: spacing.sm, marginTop: spacing.md },
  openControl: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, borderRadius: radius.card, backgroundColor: darkColors.storeSurface },
  openCopy: { flex: 1, gap: spacing.xxs },
  controlTitle: { ...typography.storeBody, color: darkColors.white, fontFamily: "Poppins_700Bold", fontWeight: "700" },
  controlHint: { ...typography.storeCaption, color: darkColors.mutedText },
  missingActions: { flexDirection: "row", gap: spacing.xs },
  missingAction: { minHeight: spacing.xl, justifyContent: "center", paddingHorizontal: spacing.sm, borderRadius: radius.button, backgroundColor: darkColors.primaryTint },
  singleMissingAction: { alignSelf: "flex-start", minHeight: spacing.xl, justifyContent: "center", paddingHorizontal: spacing.sm, borderRadius: radius.button, backgroundColor: darkColors.primaryTint },
  missingActionText: { ...typography.storeCaption, color: darkColors.primary, fontFamily: "Poppins_700Bold", fontWeight: "700" },
  customerDetails: { gap: spacing.sm, marginTop: spacing.md, paddingHorizontal: spacing.md },
  tagline: { ...typography.storeBody, color: darkColors.text },
  customerMeta: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  metaItem: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  metaText: { ...typography.storeCaption, color: darkColors.mutedText },
  dealsSlot: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
});
