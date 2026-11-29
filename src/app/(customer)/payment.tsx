import { useAuth } from "@/features/auth/AuthProvider";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Icon } from "../../components/ui/Icon";
import { RefreshableScrollView } from "../../components/ui/RefreshableScrollView";
import { apiBaseUrl, type ApiError } from "../../features/api/client";
import { fetchCustomerOrder, fetchCustomerPaymentStatus, getOrderErrorMessage, initializeCustomerPayment, type CustomerOrder, type CustomerPaymentStatus } from "../../features/orders/api";
import { darkColors, radius, spacing, typography } from "../../theme";

WebBrowser.maybeCompleteAuthSession();
const appReturnUrl = "goshopper://payment-result";
const pollIntervalMs = 4_000;
const pollLimitMs = 120_000;

export default function PaymentScreen() {
  const router = useRouter();
  const { getToken, isLoaded, isSignedIn } = useAuth();
  const { orderId } = useLocalSearchParams<{ orderId?: string }>();
  const [order, setOrder] = useState<CustomerOrder | null>(null);
  const [payment, setPayment] = useState<CustomerPaymentStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState("");
  const [paymentState, setPaymentState] = useState<"idle" | "paying" | "confirming" | "paid" | "failed" | "abandoned" | "expired" | "pending" | "needs_review" | "not_configured">("idle");
  const [remainingMs, setRemainingMs] = useState(0);
  const navigatedToOrder = useRef(false);

  const refreshServerState = useCallback(async (showLoader = false) => {
    if (!isLoaded || !orderId || !isSignedIn || !apiBaseUrl) {
      if (!isLoaded) return;
      setError(!orderId ? "No order reference was provided." : !isSignedIn ? "Sign in to view this order." : "The Go-Shopper API URL is not configured.");
      setPaymentState("not_configured");
      setLoading(false);
      return;
    }
    if (showLoader) setLoading(true);
    setError("");
    try {
      const token = await getToken();
      if (!token) throw new Error("Your session could not be verified. Sign in again, then retry.");
      const [freshOrder, freshPayment] = await Promise.all([fetchCustomerOrder(token, orderId), fetchCustomerPaymentStatus(token, orderId)]);
      setOrder(freshOrder);
      setPayment(freshPayment);
      const isExpired = freshPayment.reservationStatus === "released" || (freshPayment.reservationExpiresAt && Date.parse(freshPayment.reservationExpiresAt) <= Date.now() && freshPayment.paymentStatus !== "paid");
      if (freshPayment.paymentStatus === "paid") {
        setPaymentState("paid");
        if (!navigatedToOrder.current) {
          navigatedToOrder.current = true;
          router.replace({ pathname: "/(customer)/order/[orderId]", params: { orderId: freshOrder.orderNumber } });
        }
      } else if (freshPayment.paymentStatus === "needs_review" || freshPayment.payment?.status === "needs_refund") setPaymentState("needs_review");
      else if (isExpired || freshPayment.payment?.status === "expired") setPaymentState("expired");
      else if (freshPayment.payment?.status === "failed") setPaymentState("failed");
      else if (freshPayment.payment?.status === "abandoned") setPaymentState("abandoned");
      else if (freshPayment.payment?.status === "initialized" || freshPayment.payment?.status === "initializing") setPaymentState((current) => current === "paying" ? current : "pending");
      else if (freshPayment.paymentStatus === "pending") setPaymentState((current) => current === "paying" ? current : "idle");
    } catch (loadError) {
      const apiError = loadError as ApiError;
      setError(getOrderErrorMessage(loadError));
      if (apiError.code === "PAYMENTS_NOT_CONFIGURED" || apiError.code === "PAYMENTS_DISABLED") setPaymentState("not_configured");
    } finally { setLoading(false); }
  }, [getToken, isLoaded, isSignedIn, orderId, router]);

  useFocusEffect(useCallback(() => { void refreshServerState(true); }, [refreshServerState]));
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void refreshServerState();
    });
    return () => subscription.remove();
  }, [refreshServerState]);
  useEffect(() => {
    const expiry = payment?.reservationExpiresAt || order?.reservationExpiresAt;
    if (!expiry) return;
    const update = () => setRemainingMs(Math.max(0, Date.parse(expiry) - Date.now()));
    update();
    const timer = setInterval(update, 1_000);
    return () => clearInterval(timer);
  }, [payment?.reservationExpiresAt, order?.reservationExpiresAt]);

  const pollUntilTerminal = useCallback(async () => {
    const startedAt = Date.now();
    setPaymentState("confirming");
    while (Date.now() - startedAt < pollLimitMs) {
      const token = await getToken();
      if (!token || !orderId) break;
      try {
        const status = await fetchCustomerPaymentStatus(token, orderId);
        setPayment(status);
        if (status.paymentStatus === "paid") {
          setPaymentState("paid");
          const paidOrder = await fetchCustomerOrder(token, orderId);
          setOrder(paidOrder);
          if (!navigatedToOrder.current) {
            navigatedToOrder.current = true;
            router.replace({ pathname: "/(customer)/order/[orderId]", params: { orderId: paidOrder.orderNumber } });
          }
          return;
        }
        if (status.paymentStatus === "needs_review" || status.payment?.status === "failed" || status.payment?.status === "abandoned" || status.payment?.status === "expired" || status.reservationStatus === "released") {
          await refreshServerState();
          return;
        }
      } catch { /* A later poll can recover from a transient network failure. */ }
      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
    }
    setPaymentState((current) => current === "confirming" ? "pending" : current);
  }, [getToken, orderId, refreshServerState, router]);

  const pay = async () => {
    if (!order || paying) return;
    setPaying(true); setError(""); setPaymentState("paying");
    try {
      const token = await getToken();
      if (!token) throw new Error("Your session has expired. Sign in again.");
      const initialized = await initializeCustomerPayment(token, order.orderNumber);
      const authUrl = new URL(initialized.authorizationUrl);
      if (authUrl.protocol !== "https:" || !/(^|\.)paystack\.com$/i.test(authUrl.hostname)) throw new Error("Paystack returned an invalid secure checkout link.");
      setPaymentState("confirming");
      await WebBrowser.openAuthSessionAsync(authUrl.toString(), appReturnUrl);
      // A closed browser or missing deep-link result is not proof of failure. Ask the server.
      await pollUntilTerminal();
    } catch (paymentError) {
      const apiError = paymentError as ApiError;
      setError(getOrderErrorMessage(paymentError));
      if (apiError.code === "PAYMENTS_NOT_CONFIGURED") setPaymentState("not_configured");
      else if (apiError.code === "ORDER_EXPIRED") setPaymentState("expired");
      else setPaymentState("failed");
      await refreshServerState();
    } finally { setPaying(false); }
  };

  const retryCheck = async () => { setPaymentState("confirming"); await pollUntilTerminal(); };
  const displayStatus = paymentState === "idle" ? statusLabel(order, payment) : stateLabel(paymentState);

  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.screen}>
      <StatusBar style="light" />
      <RefreshableScrollView refreshAction={() => refreshServerState()} contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={styles.backButton}><Icon color={darkColors.white} name="back" size={spacing.lg} /></Pressable>
        <View style={styles.statusIcon}><Icon color={darkColors.primary} name="clock" size={spacing.xl} /></View>
        <Text style={styles.title}>{paymentState === "paid" ? "Payment confirmed" : "Complete your payment"}</Text>
        <Text style={styles.description}>{paymentState === "paid" ? "Your payment is confirmed. Your order is ready for the stores to fulfil." : "Pay securely with Paystack. Go-Shopper confirms payment with the server before updating your order."}</Text>

        {loading ? <View style={styles.state}><ActivityIndicator color={darkColors.primary} /><Text style={styles.muted}>Loading your order…</Text></View> : null}
        {error ? <View accessibilityRole="alert" style={styles.errorBox}><Text style={styles.errorText}>{error}</Text><Pressable onPress={() => void refreshServerState(true)} style={styles.retryButton}><Text style={styles.retryText}>Retry</Text></Pressable></View> : null}
        {order ? <>
          <View style={styles.orderCard}>
            <SummaryRow label="Order Number" value={order.orderNumber} />
            <SummaryRow label="Order Date" value={formatDate(order.createdAt)} />
            <SummaryRow label="Payment Status" value={displayStatus} />
            <SummaryRow label="Order Status" value={humanize(order.status)} />
            {payment?.payment?.status === "needs_refund" ? <Text style={styles.reviewNotice}>Payment needs support review. Do not pay again.</Text> : null}
            {order.paymentStatus !== "paid" && payment?.reservationExpiresAt && paymentState !== "expired" ? <Text style={styles.countdown}>{remainingMs > 0 ? `Payment reservation expires in ${formatRemaining(remainingMs)}.` : "Payment reservation has expired."}</Text> : null}
            <View style={styles.totalRow}><Text style={styles.totalLabel}>Total Amount</Text><Text style={styles.amount}>{formatNaira(order.totalKobo)}</Text></View>
          </View>
          {paymentState === "not_configured" ? <View style={styles.noticeBox}><Text style={styles.muted}>Payments are not configured yet. Your order is saved, but you cannot pay online right now.</Text></View> : null}
          {paymentState === "failed" ? <View style={styles.noticeBox}><Text style={styles.errorText}>Payment failed. Your order remains unpaid; you can safely try again.</Text></View> : null}
          {paymentState === "abandoned" ? <View style={styles.noticeBox}><Text style={styles.muted}>The payment was not completed. Your order remains unpaid.</Text></View> : null}
          {paymentState === "expired" ? <View style={styles.noticeBox}><Text style={styles.errorText}>Expired, not paid. This reservation has ended and cannot be charged.</Text></View> : null}
          {paymentState === "pending" ? <View style={styles.noticeBox}><Text style={styles.muted}>Still waiting for Paystack to confirm. Do not pay again while this status is pending.</Text><Pressable accessibilityRole="button" onPress={() => void retryCheck()} style={styles.retryButton}><Text style={styles.retryText}>Check again</Text></Pressable></View> : null}
          {paymentState === "confirming" || paymentState === "paying" ? <View style={styles.state}><ActivityIndicator color={darkColors.primary} /><Text style={styles.muted}>{paymentState === "paying" ? "Opening secure checkout…" : "Confirming payment with Go-Shopper…"}</Text></View> : null}
          <Text style={styles.subOrdersTitle}>Stores in this order ({order.subOrders.length})</Text>
          {order.subOrders.map((subOrder) => <View key={subOrder.id} style={styles.subOrderCard}>
            <View style={styles.subOrderHead}><Text style={styles.storeName}>{subOrder.storeName}</Text><Text style={styles.storeStatus}>{humanize(subOrder.status)}</Text></View>
            <Text style={styles.subOrderNumber}>{subOrder.subOrderNumber}</Text>
            <Text style={styles.subOrderAmount}>{formatNaira(subOrder.totalKobo)} · {subOrder.items.length} item{subOrder.items.length === 1 ? "" : "s"}</Text>
            {subOrder.items.map((item) => <View key={`${subOrder.subOrderNumber}:${item.productId}`} style={styles.itemRow}><Text numberOfLines={1} style={styles.itemName}>{item.productName} × {item.quantity}</Text><Text style={styles.itemAmount}>{formatNaira(item.lineTotalKobo)}</Text></View>)}
          </View>)}
        </> : null}
        <View style={styles.actions}>
          {order?.paymentStatus !== "paid" && paymentState !== "expired" && paymentState !== "needs_review" && paymentState !== "not_configured" ? <Pressable accessibilityRole="button" disabled={!order || loading || paying || paymentState === "pending" || paymentState === "confirming"} onPress={() => void pay()} style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed, (!order || loading || paying || paymentState === "pending" || paymentState === "confirming") && styles.disabled]}>{paying ? <ActivityIndicator color={darkColors.white} /> : <Text style={styles.primaryLabel}>Pay {order ? formatNaira(order.totalKobo) : "now"}</Text>}</Pressable> : null}
          <Pressable accessibilityRole="button" disabled={!order} onPress={() => order && router.push({ pathname: "/(customer)/order/[orderId]", params: { orderId: order.orderNumber } })} style={[styles.secondaryButton, !order && styles.disabled]}><Text style={styles.secondaryLabel}>View Order Details</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => router.replace("/(customer)/(tabs)/orders")} style={styles.shopButton}><Text style={styles.shopLabel}>My Orders</Text></Pressable>
        </View>
      </RefreshableScrollView>
    </SafeAreaView>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) { return <View style={styles.row}><Text style={styles.muted}>{label}</Text><Text style={styles.value}>{value}</Text></View>; }
function statusLabel(order: CustomerOrder | null, payment: CustomerPaymentStatus | null) {
  if (payment?.paymentStatus === "needs_review" || payment?.payment?.status === "needs_refund") return "Needs review";
  if (payment?.paymentStatus === "paid" || order?.paymentStatus === "paid") return "Paid";
  if (payment?.reservationStatus === "released" || (payment?.reservationExpiresAt && Date.parse(payment.reservationExpiresAt) <= Date.now())) return "Expired, not paid";
  return "Awaiting payment";
}
function stateLabel(state: string) { return ({ paying: "Paying", confirming: "Confirming", paid: "Paid", failed: "Failed", abandoned: "Abandoned", expired: "Expired, not paid", pending: "Still pending", needs_review: "Needs review", not_configured: "Payments not configured" } as Record<string, string>)[state] || "Awaiting payment"; }
function formatDate(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("en-NG", { year: "numeric", month: "short", day: "numeric" }); }
function formatNaira(amountKobo: number) { return `₦${(amountKobo / 100).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`; }
function formatRemaining(ms: number) { const mins = Math.floor(ms / 60_000); const secs = Math.floor((ms % 60_000) / 1_000); return mins ? `${mins} min ${secs} sec` : `${secs} sec`; }
function humanize(value: string) { return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase()); }

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: darkColors.background }, page: { flexGrow: 1, paddingHorizontal: spacing.md, paddingTop: spacing.sm, paddingBottom: spacing.lg },
  backButton: { width: spacing.xl, height: spacing.xl, alignItems: "center", justifyContent: "center", borderRadius: radius.round, backgroundColor: darkColors.primary },
  statusIcon: { width: spacing.xxl + spacing.md, height: spacing.xxl + spacing.md, marginTop: spacing.xxl, alignSelf: "center", alignItems: "center", justifyContent: "center", borderRadius: radius.round, backgroundColor: darkColors.warningSurface },
  title: { ...typography.orderTitle, marginTop: spacing.md, color: darkColors.white, textAlign: "center" }, description: { ...typography.storeBody, marginTop: spacing.xs, color: darkColors.mutedText, textAlign: "center" },
  state: { padding: spacing.lg, alignItems: "center", gap: spacing.sm }, muted: { ...typography.storeBody, color: darkColors.mutedText },
  errorBox: { marginTop: spacing.lg, padding: spacing.md, borderRadius: radius.md, backgroundColor: darkColors.errorSurface }, errorText: { ...typography.storeBody, color: darkColors.error },
  noticeBox: { marginTop: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: darkColors.storeSurface }, reviewNotice: { ...typography.storeCaption, marginTop: spacing.xs, color: darkColors.warning }, countdown: { ...typography.storeCaption, marginTop: spacing.xs, color: darkColors.primary },
  retryButton: { marginTop: spacing.sm, padding: spacing.sm, alignItems: "center" }, retryText: { ...typography.button, color: darkColors.primary },
  orderCard: { marginTop: spacing.xl, padding: spacing.md, borderWidth: 1, borderColor: darkColors.inputBorder, borderRadius: radius.md, backgroundColor: darkColors.inputSurface },
  row: { minHeight: spacing.xl, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm }, value: { ...typography.storeBody, color: darkColors.white, textAlign: "right" },
  totalRow: { minHeight: spacing.xl, marginTop: spacing.xs, paddingTop: spacing.xs, flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderTopWidth: 1, borderColor: darkColors.border }, totalLabel: { ...typography.storeSection, color: darkColors.white }, amount: { ...typography.storeSection, color: darkColors.primary },
  subOrdersTitle: { ...typography.storeSection, marginTop: spacing.lg, marginBottom: spacing.sm, color: darkColors.white }, subOrderCard: { marginBottom: spacing.xs, padding: spacing.sm, borderRadius: radius.md, backgroundColor: darkColors.storeSurface }, subOrderHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.xs }, storeName: { ...typography.storeBody, flex: 1, color: darkColors.white }, storeStatus: { ...typography.storeCaption, color: darkColors.warning }, subOrderNumber: { ...typography.storeCaption, marginTop: spacing.xxs, color: darkColors.mutedText }, subOrderAmount: { ...typography.storeBody, marginTop: spacing.xs, color: darkColors.white }, itemRow: { minHeight: spacing.lg, marginTop: spacing.xxs, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.xs }, itemName: { ...typography.storeCaption, flex: 1, color: darkColors.mutedText }, itemAmount: { ...typography.storeCaption, color: darkColors.white },
  actions: { gap: spacing.xs, marginTop: "auto", paddingTop: spacing.lg }, primaryButton: { minHeight: spacing.buttonHeight, alignItems: "center", justifyContent: "center", borderRadius: radius.round, backgroundColor: darkColors.primary }, primaryLabel: { ...typography.button, color: darkColors.white }, secondaryButton: { minHeight: spacing.buttonHeight, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: darkColors.primary, borderRadius: radius.round }, secondaryLabel: { ...typography.button, color: darkColors.primary }, shopButton: { minHeight: spacing.buttonHeight, alignItems: "center", justifyContent: "center" }, shopLabel: { ...typography.button, color: darkColors.primary }, disabled: { opacity: 0.55 }, pressed: { opacity: 0.8 },
});
