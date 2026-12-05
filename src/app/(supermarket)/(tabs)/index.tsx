import { useAuth } from "@/features/auth/AuthProvider";
import { useFocusEffect, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StoreSelector } from "../../../components/supermarket/StoreSelector";
import { Button } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Icon } from "../../../components/ui/Icon";
import { RefreshableScrollView } from "../../../components/ui/RefreshableScrollView";
import { StoreHero } from "../../../components/ui/StoreHero";
import { BottomSheet, ListCard, SectionCard, SkeletonCard, StatTile, StatusChip } from "../../../components/ui/WorkflowComponents";
import { apiMessage, fetchManagedStores, fetchOwnerDashboardSummary, updateManagedStore, type OwnerDashboardOrderAttention, type OwnerDashboardProduct, type OwnerDashboardRecentOrder, type OwnerDashboardStore } from "../../../features/supermarket/api";
import { useSupermarketStore } from "../../../features/supermarket/store";
import { darkColors, radius, spacing, typography } from "../../../theme";

type AttentionKind = "acceptance" | "dispatch" | "pickup" | "stock";
type Metric = { label: string; value: string | number; hint: string; destination: "orders" | "products"; filter?: string; lowStock?: boolean; addProduct?: boolean };

export default function SupermarketDashboardScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { getToken } = useAuth();
  const stores = useSupermarketStore((state) => state.stores);
  const selectedStoreId = useSupermarketStore((state) => state.selectedStoreId);
  const setStores = useSupermarketStore((state) => state.setStores);
  const setUnreadOrderCount = useSupermarketStore((state) => state.setUnreadOrderCount);
  const [dashboardStores, setDashboardStores] = useState<OwnerDashboardStore[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [availabilityError, setAvailabilityError] = useState("");
  const [updatingAvailability, setUpdatingAvailability] = useState(false);
  const [pendingAvailability, setPendingAvailability] = useState<boolean | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const token = await getToken();
      if (!token) throw new Error("Your session expired. Sign in again.");
      const [managedStores, dashboard] = await Promise.all([
        fetchManagedStores(token),
        fetchOwnerDashboardSummary(token),
      ]);
      setStores(managedStores);
      setDashboardStores(dashboard.stores);
    } catch (cause) {
      setError(apiMessage(cause));
    } finally {
      setLoading(false);
    }
  }, [getToken, setStores]);

  useFocusEffect(useCallback(() => {
    void loadDashboard();
  }, [loadDashboard]));

  const selectedManagedStore = stores.find((store) => store.id === selectedStoreId);
  const current = dashboardStores.find((item) =>
    item.store.id === selectedStoreId
    || item.store.slug === selectedStoreId
    || (selectedManagedStore?.slug && item.store.slug === selectedManagedStore.slug),
  );
  const summary = current?.summary;

  useEffect(() => {
    if (summary) setUnreadOrderCount(summary.activeNotificationsCount);
  }, [setUnreadOrderCount, summary]);

  const openOrders = useCallback((status?: string) => {
    router.push({ pathname: "/(supermarket)/(tabs)/orders", params: status ? { status } : {} });
  }, [router]);
  const openProducts = useCallback((params: { lowStock?: string; quickEdit?: string; addNew?: string } = {}) => {
    router.push({ pathname: "/(supermarket)/(tabs)/products", params });
  }, [router]);

  const confirmAvailabilityChange = (nextOpen: boolean) => {
    setPendingAvailability(nextOpen);
  };

  const updateAvailability = async (nextOpen: boolean) => {
    if (!current || current.store.isSuspended || !current.store.isApproved) return;
    setUpdatingAvailability(true);
    setAvailabilityError("");
    try {
      const token = await getToken();
      if (!token) throw new Error("Your session expired. Sign in again.");
      const storeKey = current.store.slug || current.store.id;
      await updateManagedStore(token, storeKey, { isOpen: nextOpen });
      setDashboardStores((items) => items.map((item) => item.store.slug === current.store.slug
        ? { ...item, store: { ...item.store, isOpen: nextOpen } }
        : item));
      setStores(stores.map((store) => store.slug === current.store.slug ? { ...store, isOpen: nextOpen } : store));
    } catch (cause) {
      setAvailabilityError(apiMessage(cause));
    } finally {
      setUpdatingAvailability(false);
    }
  };

  const refresh = useCallback(() => loadDashboard(), [loadDashboard]);
  const innerWidth = Math.min(width, spacing.dashboardMaxWidth) - spacing.md * 2;
  const metricWidth = Math.max(0, (innerWidth - spacing.dashboardColumnGap) / 2);

  const metrics: Metric[] = summary ? [
    { label: "Sales", value: formatNaira(summary.salesTodayKobo), hint: "Paid merchandise today", destination: "orders" },
    { label: "Orders today", value: summary.ordersToday, hint: "Paid orders", destination: "orders" },
    { label: "New orders", value: summary.newOrdersCount, hint: "Paid, waiting to accept", destination: "orders", filter: "pending_fulfilment" },
    { label: "To pack", value: summary.stageCounts.toPack, hint: "Accepted and preparing", destination: "orders", filter: "preparing" },
    { label: "Ready for pickup", value: summary.stageCounts.readyForPickup, hint: "Awaiting handoff", destination: "orders", filter: "ready_for_dispatch" },
    { label: "Low stock", value: summary.lowStockCount, hint: "1 to 5 units left", destination: "products", lowStock: true },
    { label: "Listed products", value: summary.listedProductCount, hint: "Available for sale", destination: "products" },
  ] : [];

  const attentionRows: { key: string; kind: AttentionKind; title: string; detail: string; item: OwnerDashboardOrderAttention | OwnerDashboardProduct }[] = current ? [
    ...current.attention.paidAwaitingAcceptance.map((item) => ({ key: `accept-${item.reference}`, kind: "acceptance" as const, title: "Paid order waiting", detail: `${item.reference} · ${formatNaira(item.totalKobo || 0)}`, item })),
    ...current.attention.readyForDispatchWithoutRider.map((item) => ({ key: `rider-${item.reference}`, kind: "dispatch" as const, title: "Ready, no rider assigned", detail: `${item.reference} · ${humanize(item.status || "ready_for_dispatch")}`, item })),
    ...current.attention.pickupIssues.map((item) => ({ key: `pickup-${item.reference}`, kind: "pickup" as const, title: "Pickup issue reported", detail: `${item.reference}${item.reason ? ` · ${item.reason}` : ""}`, item })),
    ...current.attention.outOfStockProducts.map((item) => ({ key: `stock-${item.productKey}`, kind: "stock" as const, title: "Out of stock", detail: item.name, item })),
  ] : [];

  const handleAttention = (kind: AttentionKind, item?: OwnerDashboardOrderAttention | OwnerDashboardProduct) => {
    if (kind === "stock" && item && "productKey" in item) openProducts({ quickEdit: item.productKey });
    else if (kind === "dispatch" || kind === "pickup") openOrders("ready_for_dispatch");
    else openOrders("pending_fulfilment");
  };

  const renderSkeleton = () => <View style={styles.pageContent}>
    <SkeletonCard lines={2} />
    <SectionCard title="Today at your store"><View style={styles.metricGrid}>{metrics.map((metric) => <View key={metric.label} style={[styles.metricCell, { width: metricWidth }]}><SkeletonCard lines={2} /></View>)}</View></SectionCard>
    <SectionCard title="Needs attention"><SkeletonCard lines={2} /></SectionCard>
    <SectionCard title="Quick actions"><SkeletonCard lines={2} /></SectionCard>
    <SectionCard title="Recent orders"><SkeletonCard lines={3} /></SectionCard>
    <SectionCard title="Low stock"><SkeletonCard lines={2} /></SectionCard>
    <View style={styles.availableGrid}><SkeletonCard lines={2} /><SkeletonCard lines={2} /></View>
  </View>;

  return <SafeAreaView edges={["top"]} style={styles.screen}>
    <StatusBar style="light" />
    <RefreshableScrollView refreshAction={refresh} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
      <View style={styles.pageContent}>
        <View style={styles.heading}>
          <View style={styles.headingCopy}>
            <Text style={styles.eyebrow}>STORE OPERATIONS</Text>
            <Text style={styles.title}>Dashboard</Text>
          </View>
          <View style={styles.headingMark}><Icon color={darkColors.primary} name="store" size={spacing.lg} /></View>
        </View>

        {stores.length > 1 ? <StoreSelector /> : null}
        {error && current ? <SectionCard><Text accessibilityRole="alert" style={styles.errorText}>{error}</Text><Button title="Retry" onPress={() => void loadDashboard()} /></SectionCard> : null}
        {availabilityError ? <SectionCard><Text accessibilityRole="alert" style={styles.errorText}>{availabilityError}</Text><Button title="Retry" onPress={() => current && void updateAvailability(!current.store.isOpen)} /></SectionCard> : null}

        {loading && !current ? renderSkeleton() : null}
        {!loading && !current && !error && !stores.length ? <EmptyState icon="store" title="No store found" description="Your store dashboard will appear here after a store is assigned to your account." /> : null}
        {!loading && !current && error ? <SectionCard><Text accessibilityRole="alert" style={styles.errorText}>{error}</Text><Button title="Retry" onPress={() => void loadDashboard()} /></SectionCard> : null}

        {current && summary ? <>
          <StoreHero
            mode="owner"
            onAddBanner={() => router.push("/(supermarket)/store-profile")}
            onAddLogo={() => router.push("/(supermarket)/store-profile")}
            onOpenChangeRequested={confirmAvailabilityChange}
            store={current.store}
            updatingOpen={updatingAvailability}
          />

          <SectionCard title="Today at your store" style={styles.section}>
            <View style={styles.metricGrid}>
              {metrics.map((metric) => <View key={metric.label} style={[styles.metricCell, { width: metricWidth }]}>
                <StatTile
                  hint={metric.hint}
                  label={metric.label}
                  onPress={() => metric.destination === "orders"
                    ? openOrders(metric.filter)
                    : openProducts(metric.lowStock ? { lowStock: "true" } : {})}
                  value={metric.value}
                />
              </View>)}
            </View>
          </SectionCard>

          <SectionCard title="Needs attention" style={styles.section}>
            {attentionRows.length ? attentionRows.map((row) => <ListCard key={row.key} onPress={() => handleAttention(row.kind, row.item)} right={<StatusChip label={row.kind === "stock" ? "Stock" : row.kind === "acceptance" ? "New" : row.kind === "pickup" ? "Pickup" : "Dispatch"} tone={row.kind === "pickup" || row.kind === "stock" ? "warning" : "neutral"} />}>
              <Text numberOfLines={1} style={styles.rowTitle}>{row.title}</Text>
              <Text numberOfLines={2} style={styles.rowDetail}>{row.detail}</Text>
            </ListCard>) : <EmptyState icon="orders" title="All caught up" description="No paid orders or stock issues need your attention." />}
          </SectionCard>

          <SectionCard title="Quick actions" style={styles.section}>
            <View style={styles.quickGrid}>
              <QuickAction label="Add product" icon="plus" onPress={() => openProducts({ addNew: "true" })} />
              <QuickAction label="View orders" icon="orders" onPress={() => openOrders()} />
              <QuickAction label="Update stock and prices" icon="store" onPress={() => openProducts()} />
              <QuickAction label="Store profile and hours" icon="clock" onPress={() => router.push("/(supermarket)/store-profile")} />
            </View>
            <View style={styles.comingGrid}>
              <ListCard right={<StatusChip label="Coming soon" />}><Text style={styles.rowTitle}>Promotions</Text></ListCard>
              <ListCard right={<StatusChip label="Coming soon" />}><Text style={styles.rowTitle}>Reviews</Text></ListCard>
            </View>
          </SectionCard>

          <SectionCard title="Recent orders" action={<Pressable accessibilityRole="button" onPress={() => openOrders()}><Text style={styles.link}>View all</Text></Pressable>} style={styles.section}>
            {current.recentOrders.length ? current.recentOrders.map((order) => <RecentOrder key={order.reference} order={order} onPress={() => router.push({ pathname: "/(supermarket)/order/[orderId]", params: { storeId: current.store.slug || current.store.id, orderId: order.subOrderNumber } })} />) : <EmptyState icon="orders" title="No orders yet" description="Paid customer orders will appear here." />}
          </SectionCard>

          <SectionCard title="Low stock" action={current.lowStockProducts.length ? <Pressable accessibilityRole="button" onPress={() => openProducts({ lowStock: "true" })}><Text style={styles.link}>View all</Text></Pressable> : undefined} style={styles.section}>
            {current.lowStockProducts.length ? current.lowStockProducts.map((product) => <ListCard key={product.productKey} right={<Pressable accessibilityRole="button" onPress={() => openProducts({ quickEdit: product.productKey, lowStock: "true" })} style={styles.editButton}><Text style={styles.editText}>Quick edit</Text></Pressable>}>
              <Text numberOfLines={1} style={styles.rowTitle}>{product.name}</Text>
              <Text style={styles.rowDetail}>{product.stockQuantity} left · {formatNaira(product.priceKobo)}</Text>
            </ListCard>) : <EmptyState icon="store" title="Stock looks good" description="No listed products have low stock right now." />}
          </SectionCard>

          <View style={styles.availableGrid}>
            <UnavailableCard title="Earnings and payouts" />
            <UnavailableCard title="Ratings and reviews" />
          </View>
        </> : null}
      </View>
    </RefreshableScrollView>
    <BottomSheet
      visible={pendingAvailability !== null}
      title={pendingAvailability ? "Open this store?" : "Close this store?"}
      onClose={() => setPendingAvailability(null)}
    >
      <Text style={styles.confirmText}>{pendingAvailability
        ? `${current?.store.name || "This store"} will start accepting customer orders.`
        : `${current?.store.name || "This store"} will stop accepting customer orders.`}</Text>
      <View style={styles.confirmActions}>
        <Pressable accessibilityRole="button" onPress={() => setPendingAvailability(null)} style={styles.cancelAction}><Text style={styles.cancelText}>Cancel</Text></Pressable>
        <Button title={pendingAvailability ? "Open store" : "Close store"} loading={updatingAvailability} onPress={() => {
          if (pendingAvailability === null) return;
          const nextOpen = pendingAvailability;
          setPendingAvailability(null);
          void updateAvailability(nextOpen);
        }} />
      </View>
    </BottomSheet>
  </SafeAreaView>;
}

function QuickAction({ label, icon, onPress }: { label: string; icon: "plus" | "orders" | "store" | "clock"; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.quickAction, pressed && styles.pressed]}>
    <View style={styles.quickIcon}><Icon color={darkColors.primary} name={icon} size={spacing.lg} /></View>
    <Text style={styles.quickLabel}>{label}</Text>
  </Pressable>;
}

function RecentOrder({ order, onPress }: { order: OwnerDashboardRecentOrder; onPress: () => void }) {
  const tone = order.status === "cancelled" ? "error" : order.status === "delivered" ? "success" : "neutral";
  return <ListCard onPress={onPress} right={<StatusChip label={humanize(order.status)} tone={tone} />}>
    <View style={styles.recentHeading}>
      <Text numberOfLines={1} style={styles.rowTitle}>{order.reference}</Text>
      <Text style={styles.orderAmount}>{formatNaira(order.amountKobo)}</Text>
    </View>
    {order.customerFirstName ? <Text style={styles.rowDetail}>{order.customerFirstName}</Text> : null}
    <Text style={styles.rowDetail}>{order.itemQuantity} item{order.itemQuantity === 1 ? "" : "s"} · Order total</Text>
  </ListCard>;
}

function UnavailableCard({ title }: { title: string }) {
  return <SectionCard title={title} style={styles.unavailableCard}>
    <StatusChip label="Not available yet" />
    <Text style={styles.rowDetail}>This information is not available yet.</Text>
  </SectionCard>;
}

function formatNaira(amountKobo: number) {
  return `₦${(amountKobo / 100).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function humanize(value: string) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: darkColors.background },
  scrollContent: { paddingBottom: spacing.xl },
  pageContent: { width: "100%", maxWidth: spacing.dashboardMaxWidth, alignSelf: "center", paddingHorizontal: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.xl, gap: spacing.dashboardSectionGap },
  heading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md },
  headingCopy: { flex: 1, gap: spacing.xxs },
  eyebrow: { ...typography.storeCaption, color: darkColors.primary, fontFamily: "Poppins_700Bold", fontWeight: "700", letterSpacing: spacing.xxs / 2 },
  title: { ...typography.orderTitle, color: darkColors.text },
  headingMark: { width: spacing.xxl, height: spacing.xxl, alignItems: "center", justifyContent: "center", borderRadius: radius.round, backgroundColor: darkColors.storeSurface },
  section: { marginTop: spacing.xxs },
  metricGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: spacing.dashboardColumnGap, rowGap: spacing.xs },
  metricCell: { flexGrow: 0, flexShrink: 0 },
  errorText: { ...typography.storeCaption, color: darkColors.error },
  rowTitle: { ...typography.storeBody, color: darkColors.text, fontFamily: "Poppins_700Bold", fontWeight: "700" },
  rowDetail: { ...typography.storeCaption, color: darkColors.mutedText },
  link: { ...typography.storeCaption, color: darkColors.primary, fontFamily: "Poppins_700Bold", fontWeight: "700" },
  quickGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: spacing.dashboardColumnGap, rowGap: spacing.xs },
  quickAction: { width: "48%", minHeight: spacing.dashboardQuickActionHeight, justifyContent: "space-between", padding: spacing.sm, borderRadius: radius.card, backgroundColor: darkColors.background },
  quickIcon: { width: spacing.xl, height: spacing.xl, alignItems: "center", justifyContent: "center", borderRadius: radius.md, backgroundColor: darkColors.primaryTint },
  quickLabel: { ...typography.storeCaption, color: darkColors.text, fontFamily: "Poppins_500Medium", fontWeight: "500" },
  comingGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  recentHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.xs },
  orderAmount: { ...typography.storeBody, color: darkColors.primary, fontFamily: "Poppins_700Bold", fontWeight: "700" },
  editButton: { minHeight: spacing.xl, justifyContent: "center", paddingHorizontal: spacing.sm, borderRadius: radius.button, backgroundColor: darkColors.primaryTint },
  editText: { ...typography.storeCaption, color: darkColors.primary, fontFamily: "Poppins_700Bold", fontWeight: "700" },
  availableGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  unavailableCard: { flexGrow: 1, flexBasis: "48%" },
  confirmText: { ...typography.storeBody, color: darkColors.text },
  confirmActions: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  cancelAction: { minHeight: spacing.buttonHeight, flex: 1, alignItems: "center", justifyContent: "center", borderRadius: radius.button, backgroundColor: darkColors.storeSurface },
  cancelText: { ...typography.button, color: darkColors.text },
  pressed: { opacity: 0.78 },
});
