import { useAuth } from "@/features/auth/AuthProvider";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { RefreshableScrollView } from "../../../components/ui/RefreshableScrollView";
import { StoreSelector } from "../../../components/supermarket/StoreSelector";
import { Icon } from "../../../components/ui/Icon";
import { apiBaseUrl } from "../../../features/api/client";
import { apiMessage, fetchDashboardSummary, fetchManagedStores, type DashboardSummary, type StoreRecentOrder } from "../../../features/supermarket/api";
import { useSupermarketStore } from "../../../features/supermarket/store";
import { radius, spacing, typography } from "../../../theme";

export default function SupermarketDashboardScreen() {
  const router = useRouter();
  const { getToken } = useAuth();
  const stores = useSupermarketStore((state) => state.stores);
  const selectedStoreId = useSupermarketStore((state) => state.selectedStoreId);
  const setStores = useSupermarketStore((state) => state.setStores);
  const setUnreadOrderCount = useSupermarketStore((state) => state.setUnreadOrderCount);
  const [storesLoading, setStoresLoading] = useState(true);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [recentOrders, setRecentOrders] = useState<StoreRecentOrder[]>([]);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [error, setError] = useState("");

  const loadStores = useCallback(async () => {
    setStoresLoading(true);
    setError("");
    try {
      const token = await getToken();
      if (!token) throw new Error("Your session could not be verified. Sign in again.");
      setStores(await fetchManagedStores(token));
    } catch (loadError) {
      setError(apiMessage(loadError));
    } finally {
      setStoresLoading(false);
    }
  }, [getToken, setStores]);

  const loadSummary = useCallback(async (storeId = selectedStoreId) => {
    if (!storeId) return;
    setSummaryLoading(true);
    setError("");
    try {
      const token = await getToken();
      if (!token) throw new Error("Your session could not be verified. Sign in again.");
      const result = await fetchDashboardSummary(token, storeId);
      setSummary(result.summary);
      setUnreadOrderCount(result.summary.unreadNotificationsCount);
      setRecentOrders(result.recentOrders);
    } catch (loadError) {
      setError(apiMessage(loadError));
      setSummary(null);
      setRecentOrders([]);
    } finally {
      setSummaryLoading(false);
    }
  }, [getToken, selectedStoreId, setUnreadOrderCount]);

  useEffect(() => { void Promise.resolve().then(() => void loadStores()); }, [loadStores]);
  useEffect(() => {
    if (selectedStoreId && stores.some((store) => store.id === selectedStoreId)) {
      void Promise.resolve().then(() => void loadSummary(selectedStoreId));
    }
  }, [loadSummary, selectedStoreId, stores]);

  const refresh = useCallback(async () => {
    if (selectedStoreId) await loadSummary(selectedStoreId);
    else await loadStores();
  }, [loadStores, loadSummary, selectedStoreId]);

  const selectedStore = stores.find((store) => store.id === selectedStoreId);
  const metricCards = useMemo(() => summary ? [
    { label: "Total orders", value: summary.totalOrders, hint: "Across this store", accent: palette.orange },
    { label: "New orders", value: summary.newOrdersCount, hint: "Paid, waiting to accept", accent: palette.gold },
    { label: "Awaiting fulfilment", value: summary.awaitingFulfilmentOrders, hint: "Ready to accept", accent: palette.orange },
    { label: "Preparing", value: summary.preparingOrders, hint: "Being packed", accent: palette.blue },
    { label: "Ready for dispatch", value: summary.readyForDispatchOrders, hint: "Rider handoff next", accent: palette.violet },
    { label: "Dispatched", value: summary.dispatchedOrders, hint: "Out for delivery", accent: palette.teal },
    { label: "Completed", value: summary.completedOrders, hint: "Delivered", accent: palette.green },
    { label: "Cancelled", value: summary.cancelledOrders, hint: "Closed orders", accent: palette.muted },
  ] : [], [summary]);
  const activeQueue = summary ? summary.awaitingFulfilmentOrders + summary.preparingOrders + summary.readyForDispatchOrders : 0;

  return <SafeAreaView edges={["top"]} style={styles.screen}>
    <StatusBar style="dark" />
    <RefreshableScrollView refreshAction={refresh} contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
      <View style={styles.masthead}>
        <View><Text style={styles.kicker}>GO-SHOPPER  /  OPERATIONS</Text><Text style={styles.title}>Store overview</Text></View>
        <View style={styles.liveTag}><View style={styles.liveDot}/><Text style={styles.liveText}>LIVE</Text></View>
      </View>
      <Text style={styles.subtitle}>Your shop floor, at a glance.</Text>
      <StoreSelector />

      {storesLoading ? <View style={styles.state}><ActivityIndicator color={palette.orange} /><Text style={styles.stateText}>Loading stores...</Text></View> : null}
      {!storesLoading && !error && stores.length === 0 ? <EmptyState icon="store" title="No stores found" description="This supermarket account does not have a store assigned yet." /> : null}
      {selectedStore ? <View style={styles.storeStatus}>
        <View style={styles.statusRail}/>
        <View style={styles.statusCopy}><Text style={styles.statusEyebrow}>STORE STATUS</Text><Text style={styles.statusName}>{selectedStore.name}</Text><Text style={styles.statusHint}>{!selectedStore.isApproved ? "Awaiting admin approval" : selectedStore.isSuspended ? "Suspended by Go-Shopper" : selectedStore.isOpen ? "Taking orders now" : "Temporarily closed"}</Text></View>
        <View style={[styles.statusBadge, selectedStore.isOpen && selectedStore.isApproved && !selectedStore.isSuspended ? styles.activeBadge : styles.inactiveBadge]}><View style={[styles.statusDot, selectedStore.isOpen && selectedStore.isApproved && !selectedStore.isSuspended ? styles.activeDot : styles.inactiveDot]} /><Text style={styles.statusBadgeText}>{selectedStore.isSuspended ? "Paused" : selectedStore.isOpen ? "Open" : "Closed"}</Text></View>
      </View> : null}

      {error ? <View accessibilityRole="alert" style={styles.errorBox}><Text style={styles.errorText}>{error}</Text><Button title="Retry" onPress={() => void (stores.length ? loadSummary() : loadStores())} /></View> : null}
      {summaryLoading && !summary ? <View style={styles.state}><ActivityIndicator color={palette.orange} /><Text style={styles.stateText}>Loading dashboard totals...</Text></View> : null}
      {summary ? <>
        <Pressable accessibilityRole="button" onPress={() => router.navigate("/(supermarket)/(tabs)/orders")} style={styles.queueCard}>
          <View style={styles.queueOrb}/>
          <View style={styles.queueTop}><View><Text style={styles.queueEyebrow}>ACTIVE FULFILMENT</Text><Text style={styles.queueTitle}>{activeQueue ? "Orders in motion" : "Clear runway"}</Text></View><View style={styles.queueIcon}><Icon color={palette.cream} name="orders" size={20}/></View></View>
          <View style={styles.queueBottom}><View style={styles.queueNumberRow}><Text style={styles.queueNumber}>{activeQueue}</Text><Text style={styles.queueUnit}>{activeQueue === 1 ? "ORDER" : "ORDERS"}</Text></View><View style={styles.queueAction}><Text style={styles.queueActionText}>OPEN ORDER BOARD</Text><Text style={styles.queueArrow}>{"\u2197"}</Text></View></View>
          <Text style={styles.queueCaption}>Awaiting fulfilment, preparation or rider handoff</Text>
        </Pressable>

        <View style={styles.sectionHeading}><View><Text style={styles.sectionKicker}>01  /  THE PIPELINE</Text><Text style={styles.sectionTitle}>Order overview</Text></View><Text style={styles.sectionCount}>06 STAGES</Text></View>
        <View style={styles.metrics}>{metricCards.map((metric, index) => <View key={metric.label} style={[styles.metricCard, index === 0 && styles.metricCardFeatured]}>
          <View style={[styles.metricMarker, { backgroundColor: metric.accent }]}/><View style={styles.metricContent}><View style={styles.metricTop}><Text style={styles.metricValue}>{metric.value}</Text><View style={[styles.metricMark, { backgroundColor: `${metric.accent}1A` }]}><View style={[styles.metricMarkDot, { backgroundColor: metric.accent }]}/></View></View><Text style={styles.metricLabel}>{metric.label}</Text><Text style={styles.metricHint}>{metric.hint}</Text></View>
        </View>)}</View>
        {summary.customerActionRequiredOrders || summary.unableToFulfilOrders ? <View style={styles.exceptionNotice}>
          <View style={styles.noticeMark}><Text style={styles.noticeMarkText}>!</Text></View><View style={styles.noticeCopyWrap}><Text style={styles.noticeTitle}>A few orders need you</Text>
          <Text style={styles.noticeCopy}>{summary.customerActionRequiredOrders} awaiting customer decision - {summary.unableToFulfilOrders} unable to fulfil</Text></View>
        </View> : null}
        <View style={styles.recentHeader}><View><Text style={styles.sectionKicker}>02  /  THE LATEST</Text><Text style={styles.sectionTitle}>Recent orders</Text></View><Pressable accessibilityRole="button" onPress={() => router.navigate("/(supermarket)/(tabs)/orders")} style={styles.viewAllButton}><Text style={styles.viewAll}>View all</Text></Pressable></View>
        {recentOrders.length ? recentOrders.map((order) => <Pressable key={order.subOrderNumber} accessibilityRole="button" onPress={() => router.push({ pathname: "/(supermarket)/order/[orderId]", params: { storeId: selectedStoreId ?? "", orderId: order.subOrderNumber } })} style={styles.orderCard}>
          <View style={styles.orderTop}><View style={styles.orderRefWrap}><Text style={styles.orderEyebrow}>ORDER REF</Text><Text numberOfLines={1} style={styles.orderRef}>{order.subOrderNumber}</Text></View><Text style={styles.orderAmount}>{formatNaira(order.totalKobo)}</Text></View>
          <Text style={styles.orderMeta}>{order.itemCount} item{order.itemCount === 1 ? "" : "s"} - Parent {order.parentOrderNumber}</Text>
          <View style={styles.orderBottom}><View style={[styles.paymentPill, order.paymentStatus === "paid" ? styles.paidPill : styles.pendingPill]}><View style={[styles.paymentDot, order.paymentStatus === "paid" ? styles.paidDot : styles.pendingDot]}/><Text style={order.paymentStatus === "paid" ? styles.paid : styles.pending}>{order.paymentStatus === "paid" ? "Paid" : "Payment review"}</Text></View><Text style={styles.orderStatus}>{humanize(order.status)} - {formatDate(order.createdAt)}</Text></View>
        </Pressable>) : <Text style={styles.noRecent}>No orders for this store yet.</Text>}
      </> : null}
      {!apiBaseUrl ? <Text style={styles.apiUnavailable}>Configure the API base URL to load live store data.</Text> : null}
    </RefreshableScrollView>
  </SafeAreaView>;
}

function formatNaira(amountKobo: number) { return "\u20A6" + (amountKobo / 100).toLocaleString("en-NG"); }
function formatDate(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? "-" : date.toLocaleDateString("en-NG", { day: "numeric", month: "short" }); }
function humanize(value: string) { return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase()); }

const palette = { cream: "#F6F2E9", paper: "#FFFDF8", ink: "#1B2638", secondary: "#717887", line: "#E9E3D9", orange: "#EA5A16", gold: "#CB8A1A", blue: "#5276D8", violet: "#8660BC", teal: "#21869A", green: "#27835C", muted: "#8F9299", navy: "#1D2A42" };

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.cream },
  page: { paddingHorizontal: spacing.md, paddingTop: spacing.sm, paddingBottom: spacing.xl },
  masthead: { minHeight: 50, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  kicker: { fontFamily: "Poppins_700Bold", fontSize: 9, letterSpacing: 1.35, color: palette.orange },
  title: { ...typography.storeTitle, marginTop: 2, color: palette.ink },
  liveTag: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 7, borderWidth: 1, borderColor: "#DADFD7", borderRadius: radius.round, backgroundColor: "#F0F5EE" },
  liveDot: { width: 7, height: 7, borderRadius: radius.round, backgroundColor: palette.green },
  liveText: { fontFamily: "Poppins_700Bold", fontSize: 9, letterSpacing: 1, color: palette.green },
  subtitle: { ...typography.storeBody, marginTop: 0, marginBottom: spacing.md, color: palette.secondary },
  state: { padding: spacing.lg, alignItems: "center", gap: spacing.sm },
  stateText: { ...typography.storeCaption, color: palette.secondary },
  storeStatus: { minHeight: 75, marginBottom: spacing.md, padding: spacing.sm, flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderColor: palette.line, borderRadius: radius.md, backgroundColor: palette.paper },
  statusRail: { width: 4, alignSelf: "stretch", borderRadius: radius.round, backgroundColor: palette.orange },
  statusCopy: { flex: 1 },
  statusEyebrow: { fontFamily: "Poppins_700Bold", fontSize: 9, letterSpacing: 1, color: palette.secondary },
  statusName: { ...typography.storeBody, fontFamily: "Poppins_700Bold", color: palette.ink },
  statusHint: { ...typography.storeCaption, fontSize: 10, color: palette.secondary },
  statusBadge: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 9, paddingVertical: 6, borderRadius: radius.round },
  activeBadge: { backgroundColor: "#E6F3E9" },
  inactiveBadge: { backgroundColor: "#F8E9DA" },
  statusDot: { width: 6, height: 6, borderRadius: radius.round },
  activeDot: { backgroundColor: palette.green },
  inactiveDot: { backgroundColor: palette.orange },
  statusBadgeText: { fontFamily: "Poppins_700Bold", fontSize: 10, color: palette.ink },
  queueCard: { overflow: "hidden", marginBottom: spacing.lg, padding: spacing.md, borderRadius: 22, backgroundColor: palette.navy },
  queueOrb: { position: "absolute", top: -56, right: -28, width: 178, height: 178, borderWidth: 1, borderColor: "rgba(255,255,255,0.08)", borderRadius: 100, backgroundColor: "rgba(234,90,22,0.13)" },
  queueTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  queueEyebrow: { fontFamily: "Poppins_700Bold", fontSize: 9, letterSpacing: 1.4, color: "#FFB58D" },
  queueTitle: { ...typography.storeSection, marginTop: 3, color: palette.cream },
  queueIcon: { width: 36, height: 36, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(255,255,255,0.18)", borderRadius: 12, backgroundColor: "rgba(255,255,255,0.08)" },
  queueBottom: { marginTop: spacing.sm, flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" },
  queueNumberRow: { flexDirection: "row", alignItems: "baseline", gap: 8 },
  queueNumber: { fontFamily: "Poppins_700Bold", fontSize: 48, lineHeight: 54, color: palette.cream },
  queueUnit: { fontFamily: "Poppins_700Bold", fontSize: 9, letterSpacing: 1, color: "#FFB58D" },
  queueAction: { marginBottom: 5, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 10, paddingVertical: 8, borderRadius: radius.round, backgroundColor: palette.orange },
  queueActionText: { fontFamily: "Poppins_700Bold", fontSize: 8, letterSpacing: 0.45, color: "#FFFFFF" },
  queueArrow: { fontSize: 13, color: "#FFFFFF" },
  queueCaption: { ...typography.homeCaption, marginTop: 2, color: "#C1C8D2" },
  sectionHeading: { marginBottom: spacing.sm, flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" },
  sectionKicker: { fontFamily: "Poppins_700Bold", fontSize: 9, letterSpacing: 1.1, color: palette.orange },
  sectionTitle: { ...typography.storeSection, marginTop: 1, color: palette.ink },
  sectionCount: { marginBottom: 4, fontFamily: "Poppins_700Bold", fontSize: 8, letterSpacing: 0.8, color: palette.secondary },
  metrics: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: spacing.xs },
  metricCard: { width: "48.5%", minHeight: 96, flexDirection: "row", overflow: "hidden", borderWidth: 1, borderColor: palette.line, borderRadius: 15, backgroundColor: palette.paper },
  metricCardFeatured: { backgroundColor: "#FFF8F0", borderColor: "#F1D7C6" },
  metricMarker: { width: 4 },
  metricContent: { flex: 1, paddingHorizontal: 10, paddingVertical: 9 },
  metricTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  metricValue: { fontFamily: "Poppins_700Bold", fontSize: 25, lineHeight: 30, color: palette.ink },
  metricMark: { width: 18, height: 18, alignItems: "center", justifyContent: "center", borderRadius: radius.round },
  metricMarkDot: { width: 6, height: 6, borderRadius: radius.round },
  metricLabel: { ...typography.storeCaption, fontFamily: "Poppins_700Bold", fontSize: 10, lineHeight: 14, color: palette.ink },
  metricHint: { ...typography.homeCaption, fontSize: 9, marginTop: 1, color: palette.secondary },
  exceptionNotice: { marginTop: spacing.md, padding: spacing.sm, flexDirection: "row", alignItems: "center", gap: spacing.sm, borderWidth: 1, borderColor: "#F0D6B7", borderRadius: radius.md, backgroundColor: "#FFF3E4" },
  noticeMark: { width: 27, height: 27, alignItems: "center", justifyContent: "center", borderRadius: radius.round, backgroundColor: "#F5D6AC" },
  noticeMarkText: { fontFamily: "Poppins_700Bold", color: "#9B5D0C" },
  noticeCopyWrap: { flex: 1 },
  noticeTitle: { ...typography.storeBody, fontFamily: "Poppins_700Bold", fontSize: 12, color: palette.ink },
  noticeCopy: { ...typography.storeCaption, marginTop: 1, fontSize: 10, color: "#9B5D0C" },
  recentHeader: { marginTop: spacing.lg, marginBottom: spacing.sm, flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" },
  viewAllButton: { marginBottom: 4, flexDirection: "row", alignItems: "center", gap: 5 },
  viewAll: { fontFamily: "Poppins_700Bold", fontSize: 11, color: palette.orange },
  viewAllArrow: { fontSize: 13, color: palette.orange },
  orderCard: { marginBottom: spacing.xs, padding: spacing.sm, borderWidth: 1, borderColor: palette.line, borderRadius: 15, backgroundColor: palette.paper },
  orderTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: spacing.xs },
  orderRefWrap: { flex: 1 },
  orderEyebrow: { fontFamily: "Poppins_700Bold", fontSize: 8, letterSpacing: 0.9, color: palette.secondary },
  orderRef: { ...typography.storeBody, fontFamily: "Poppins_700Bold", fontSize: 12, color: palette.ink },
  orderAmount: { fontFamily: "Poppins_700Bold", fontSize: 14, color: palette.ink },
  orderMeta: { ...typography.storeCaption, marginTop: 3, fontSize: 10, color: palette.secondary },
  orderBottom: { marginTop: spacing.xs, paddingTop: spacing.xs, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.xs, borderTopWidth: 1, borderColor: palette.line },
  paymentPill: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.round },
  paidPill: { backgroundColor: "#E7F3EA" },
  pendingPill: { backgroundColor: "#FFF1DD" },
  paymentDot: { width: 5, height: 5, borderRadius: radius.round },
  paidDot: { backgroundColor: palette.green },
  pendingDot: { backgroundColor: palette.gold },
  paid: { fontFamily: "Poppins_700Bold", fontSize: 9, color: palette.green },
  pending: { fontFamily: "Poppins_700Bold", fontSize: 9, color: "#A36A12" },
  orderStatus: { ...typography.storeCaption, flexShrink: 1, fontSize: 9, color: palette.secondary, textAlign: "right" },
  noRecent: { ...typography.storeBody, padding: spacing.md, color: palette.secondary, textAlign: "center" },
  errorBox: { gap: spacing.sm, marginBottom: spacing.md, padding: spacing.md, borderWidth: 1, borderColor: "#F0C9C1", borderRadius: radius.md, backgroundColor: "#FFF0EC" },
  errorText: { ...typography.storeBody, color: "#A5392F" },
  apiUnavailable: { ...typography.storeCaption, marginTop: spacing.md, color: "#A36A12", textAlign: "center" },
});
