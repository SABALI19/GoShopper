import { useAuth } from "@/features/auth/AuthProvider";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  Switch,
} from "react-native";
import MapView, { Marker, type LatLng } from "react-native-maps";
import { SafeAreaView } from "react-native-safe-area-context";
import { Icon, type IconName } from "../../components/ui/Icon";
import { RefreshableScrollView } from "../../components/ui/RefreshableScrollView";
import { apiBaseUrl } from "../../features/api/client";
import { useCartStore } from "../../features/cart/store";
import { formatKoboAsNaira } from "../../features/supermarket/money";
import {
  createCustomerOrder,
  getFreshQuoteFromError,
  getCheckoutIssues,
  getOrderErrorMessage,
  requestCheckoutQuote,
  type CheckoutItemInput,
  type CheckoutQuote,
} from "../../features/orders/api";
import { clearOrderAttemptKey, getOrderAttemptKey } from "../../features/orders/idempotency";
import { darkColors, radius, spacing, typography } from "../../theme";

const paymentMethods: { label: string; icon: IconName }[] = [
  { label: "Paystack secure checkout", icon: "card" },
];

export default function CheckoutScreen() {
  const router = useRouter();
  const { user, getToken, isLoaded, isSignedIn } = useAuth();
  const lines = useCartStore((state) => state.lines);
  const hasHydrated = useCartStore((state) => state.hasHydrated);
  const clearCart = useCartStore((state) => state.clearCart);
  const [fullName, setFullName] = useState(user ? `${user.firstName} ${user.lastName}`.trim() : "");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [quote, setQuote] = useState<CheckoutQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [orderingForSomeoneElse, setOrderingForSomeoneElse] = useState(false);
  const [mapPin, setMapPin] = useState<LatLng | null>(null);
  const [mapDraft, setMapDraft] = useState<LatLng>({ latitude: 6.5244, longitude: 3.3792 });
  const [mapVisible, setMapVisible] = useState(false);
  const [issues, setIssues] = useState<{ storeId?: string; productId?: string; message: string }[]>([]);
  const submitLock = useRef(false);
  const requestItems = useMemo<CheckoutItemInput[]>(() => lines.map(({ storeId, productId, quantity }) => ({
    storeId,
    productId,
    quantity,
  })), [lines]);

  const refreshQuote = useCallback(async () => {
    setIssues([]);
    if (!requestItems.length) {
      setQuote(null);
      setError("");
      return;
    }
    if (!isLoaded) return;
    if (!isSignedIn) {
      setQuote(null);
      setError("Sign in to verify your cart and continue to checkout.");
      return;
    }
    if (!apiBaseUrl) {
      setQuote(null);
      setError("The Go-Shopper API URL is not configured for this app build.");
      return;
    }

    setQuoteLoading(true);
    setError("");
    try {
      const token = await getToken();
      if (!token) throw new Error("Your session could not be verified. Sign in again, then retry.");
      const freshQuote = await requestCheckoutQuote(token, requestItems);
      setQuote(freshQuote);
    } catch (requestError) {
      setQuote(null);
      setError(getOrderErrorMessage(requestError));
      setIssues(getCheckoutIssues(requestError));
    } finally {
      setQuoteLoading(false);
    }
  }, [getToken, isLoaded, isSignedIn, requestItems]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => { if (active) void refreshQuote(); });
    return () => { active = false; };
  }, [refreshQuote]);

  const placeOrder = async () => {
    if (submitLock.current) return;
    if (!fullName.trim() || !address.trim() || !phone.trim()) {
      setError("Complete your delivery details before placing the order.");
      return;
    }
    if (!mapPin) {
      setError("Confirm your delivery pin on the map before placing the order.");
      return;
    }
    if (!requestItems.length) {
      setError("Add items to your cart before placing an order.");
      return;
    }
    if (!isSignedIn) {
      setError("Sign in to continue to checkout.");
      return;
    }

    submitLock.current = true;
    setSubmitting(true);
    setError("");
    setIssues([]);
    try {
      const token = await getToken();
      if (!token) throw new Error("Your session could not be verified. Sign in again, then retry.");
      const request = {
        items: requestItems,
        quoteToken: "",
        orderingForSomeoneElse,
        delivery: { fullName: fullName.trim(), address: address.trim(), phone: phone.trim(), location: { type: "Point" as const, coordinates: [mapPin.longitude, mapPin.latitude] as [number, number] } },
      };
      const latestQuote = await requestCheckoutQuote(token, requestItems, { delivery: request.delivery, orderingForSomeoneElse });
      if (!latestQuote.isEligible) {
        setQuote(latestQuote);
        setError(`Orders from multiple stores require at least ${formatNaira(latestQuote.multiStoreMinimumKobo)} in merchandise. Add ${formatNaira(latestQuote.amountRemainingKobo)} more to continue.`);
        return;
      }
      if (!quote || !sameQuotePrices(quote, latestQuote)) {
        setQuote(latestQuote);
        setError("Prices or fees changed. Review the verified total below, then tap Place Order again to confirm.");
        return;
      }
      request.quoteToken = latestQuote.quoteToken;

      const idempotencyKey = await getOrderAttemptKey(request);
      const result = await createCustomerOrder(token, request, idempotencyKey);
      try { await clearOrderAttemptKey(); } catch { /* A leftover key safely replays this same request. */ }
      clearCart();
      router.replace({ pathname: "/(customer)/payment", params: { orderId: result.order.orderNumber } });
    } catch (requestError) {
      const freshQuote = getFreshQuoteFromError(requestError);
      if (freshQuote) setQuote(freshQuote);
      setError(getOrderErrorMessage(requestError));
      setIssues(getCheckoutIssues(requestError));
      if (!freshQuote && requestError && typeof requestError === "object" && "status" in requestError && requestError.status === 409) {
        await refreshQuote();
      }
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  };

  if (!hasHydrated || !isLoaded) {
    return <ScreenState message="Loading your checkout…" loading />;
  }

  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.screen}>
      <StatusBar style="light" />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.keyboardLayout}>
        <RefreshableScrollView refreshAction={refreshQuote} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Text style={styles.sectionTitle}>Delivery Address</Text>
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: orderingForSomeoneElse }} onPress={() => setOrderingForSomeoneElse((value) => !value)} style={styles.recipientToggle}><Text style={styles.recipientToggleText}>I’m ordering for someone else</Text><Switch value={orderingForSomeoneElse} onValueChange={setOrderingForSomeoneElse} trackColor={{ false: darkColors.border, true: darkColors.primary }} thumbColor={darkColors.white} /></Pressable>
          <View style={styles.addressFields}>
            <View style={styles.field}>
              <Text style={styles.fieldLabel}>{orderingForSomeoneElse ? "Recipient name" : "Full Name"}</Text>
              <TextInput autoCapitalize="words" onChangeText={setFullName} placeholder="Enter Full Name" placeholderTextColor={darkColors.placeholder} style={styles.input} value={fullName} />
            </View>
            <View style={styles.field}>
              <Text style={styles.fieldLabel}>Delivery Address</Text>
              <TextInput multiline onChangeText={setAddress} placeholder="Enter Address" placeholderTextColor={darkColors.placeholder} style={[styles.input, styles.addressInput]} textAlignVertical="top" value={address} />
            </View>
            <View style={styles.field}>
              <Text style={styles.fieldLabel}>Phone Number</Text>
              <TextInput keyboardType="phone-pad" onChangeText={setPhone} placeholder="Enter Phone Number" placeholderTextColor={darkColors.placeholder} style={styles.input} value={phone} />
            </View>
          </View>
          <View style={styles.pinCard}><Text style={styles.pinTitle}>Delivery pin</Text><Text style={styles.pinHint}>Enter the address above, then confirm the exact destination on the map. We never use your device location as the delivery destination.</Text><Pressable accessibilityRole="button" onPress={() => { setMapDraft(mapPin || { latitude: 6.5244, longitude: 3.3792 }); setMapVisible(true); }} style={styles.pinButton}><Text style={styles.pinButtonText}>{mapPin ? "Adjust confirmed pin" : "Choose destination on map"}</Text></Pressable>{mapPin ? <Text style={styles.pinCoordinates}>Pin confirmed · {mapPin.latitude.toFixed(5)}, {mapPin.longitude.toFixed(5)}</Text> : null}</View>

          <Text style={[styles.sectionTitle, styles.paymentHeading]}>Payment Method</Text>
          <Text style={styles.comingSoon}>You’ll complete payment securely with Paystack after confirming your order.</Text>
          <View style={styles.paymentOptions}>
            {paymentMethods.map((method) => (
              <View key={method.label} accessibilityState={{ selected: true }} style={styles.paymentOption}>
                <Icon color={darkColors.primary} name={method.icon} size={spacing.md} />
                <View style={styles.paymentCopy}>
                  <Text style={styles.paymentLabel}>{method.label}</Text>
                  <Text style={styles.paymentSubtitle}>Your card details are entered on Paystack’s secure page.</Text>
                </View>
                <View style={[styles.radio, styles.radioSelected]} />
              </View>
            ))}
          </View>

          <Text style={[styles.sectionTitle, styles.summaryHeading]}>Verified Order Summary</Text>
          {!requestItems.length ? <Text style={styles.emptySummary}>Your cart is empty. Add items before checkout.</Text> : null}
          {quoteLoading && !quote ? <InlineState message="Checking live prices, stock and checkout eligibility…" loading /> : null}
          {quote ? (
            <View style={styles.summaryCard}>
              {quote.stores.map((store) => (
                <View key={store.storeId} style={styles.storeQuote}>
                  <View style={styles.storeQuoteHeader}>
                    <Text style={styles.storeQuoteName}>{store.storeName}</Text>
                  </View>
                  {store.items.map((item) => {
                    const cartLine = lines.find((line) => line.storeId === store.storeId && line.productId === item.productId);
                    return (
                      <View key={`${store.storeId}:${item.productId}`} style={styles.summaryItem}>
                        {cartLine ? <Image source={cartLine.image} style={styles.summaryImage} /> : <View style={styles.summaryImageFallback} />}
                        <View style={styles.summaryItemCopy}>
                          <Text numberOfLines={1} style={styles.summaryItemName}>{item.productName}</Text>
                          <Text style={styles.summaryItemDescription}>{item.quantity} × {formatNaira(item.unitPriceKobo)}</Text>
                        </View>
                        <Text style={styles.summaryItemPrice}>{formatNaira(item.lineTotalKobo)}</Text>
                      </View>
                    );
                  })}
                  <SummaryRow label="Store merchandise subtotal" value={formatNaira(store.merchandiseSubtotalKobo)} />
                </View>
              ))}
              <View style={styles.summaryTotals}>
                <View style={styles.summaryDivider} />
                <SummaryRow label="Merchandise subtotal" value={formatNaira(quote.merchandiseSubtotalKobo)} />
                {quote.isMultiStore && !quote.isEligible ? <Text style={styles.errorText}>Add {formatNaira(quote.amountRemainingKobo)} more to order from multiple stores.</Text> : null}
                <SummaryRow label="Delivery Fee" value={formatNaira(quote.deliveryFeeKobo)} />
                <SummaryRow label="Service Fee" value={formatNaira(quote.serviceFeeKobo)} />
                <View style={styles.totalRow}>
                  <Text style={styles.totalLabel}>Total Amount</Text>
                  <Text style={styles.totalAmount}>{formatNaira(quote.totalKobo)}</Text>
                </View>
              </View>
            </View>
          ) : null}
          {quote && !quote.isEligible ? <View style={styles.errorCard}>
            <Text style={styles.errorText}>Add {formatNaira(quote.amountRemainingKobo)} more to order from multiple stores. Delivery and service fees are excluded.</Text>
            <Pressable accessibilityRole="button" onPress={() => router.replace("/(customer)/cart")} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Update Cart</Text></Pressable>
          </View> : null}
          {error ? <View accessibilityRole="alert" style={styles.errorCard}>
            <Text style={styles.errorText}>{error}</Text>
            {issues.map((issue, index) => <Text key={`${issue.storeId}:${issue.productId}:${index}`} style={styles.issueText}>{issue.message}</Text>)}
            {requestItems.length ? <Pressable accessibilityRole="button" onPress={() => router.replace("/(customer)/cart")} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Review Cart</Text></Pressable> : null}
          </View> : null}
        </RefreshableScrollView>
        <View style={styles.footer}>
          <Pressable accessibilityRole="button" disabled={!quote?.isEligible || quoteLoading || submitting || !apiBaseUrl} onPress={() => void placeOrder()} style={({ pressed }) => [styles.placeOrderButton, pressed && styles.pressed, (!quote?.isEligible || quoteLoading || submitting || !apiBaseUrl) && styles.disabledButton]}>
            {submitting ? <ActivityIndicator color={darkColors.white} /> : <Text style={styles.placeOrderLabel}>{quoteLoading ? "Refreshing Quote…" : "Place Order"}</Text>}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
      <Modal visible={mapVisible} animationType="slide" onRequestClose={() => setMapVisible(false)}>
        <SafeAreaView style={styles.mapModal} edges={["top", "bottom"]}><View style={styles.mapHeader}><Text style={styles.mapTitle}>Confirm destination</Text><Pressable onPress={() => setMapVisible(false)}><Text style={styles.mapClose}>Close</Text></Pressable></View><Text style={styles.mapHint}>Move the pin to the address you confirmed above.</Text><MapView style={styles.map} initialRegion={{ ...mapDraft, latitudeDelta: 0.025, longitudeDelta: 0.025 }} onPress={(event) => setMapDraft(event.nativeEvent.coordinate)} onRegionChangeComplete={(region) => setMapDraft({ latitude: region.latitude, longitude: region.longitude })}><Marker coordinate={mapDraft} draggable onDragEnd={(event) => setMapDraft(event.nativeEvent.coordinate)} /></MapView><Pressable onPress={() => { setMapPin(mapDraft); setMapVisible(false); }} style={styles.confirmPin}><Text style={styles.confirmPinText}>Confirm this pin</Text></Pressable></SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

function ScreenState({ message, loading }: { message: string; loading?: boolean }) {
  return <SafeAreaView edges={["top", "bottom"]} style={styles.screen}><StatusBar style="light" /><View style={styles.loadingState}>{loading ? <ActivityIndicator color={darkColors.primary} /> : null}<Text style={styles.loadingText}>{message}</Text></View></SafeAreaView>;
}

function InlineState({ message, loading }: { message: string; loading?: boolean }) {
  return <View style={styles.inlineState}>{loading ? <ActivityIndicator color={darkColors.primary} /> : null}<Text style={styles.loadingText}>{message}</Text></View>;
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return <View style={styles.summaryRow}><Text style={styles.summaryLabel}>{label}</Text><Text style={styles.summaryValue}>{value}</Text></View>;
}

function sameQuotePrices(left: CheckoutQuote, right: CheckoutQuote) {
  const shape = (quote: CheckoutQuote) => JSON.stringify({
    stores: quote.stores.map((store) => ({
      storeId: store.storeId,
      merchandiseSubtotalKobo: store.merchandiseSubtotalKobo,
      items: store.items.map((item) => ({ productId: item.productId, quantity: item.quantity, unitPriceKobo: item.unitPriceKobo, lineTotalKobo: item.lineTotalKobo })),
    })),
    multiStoreMinimumKobo: quote.multiStoreMinimumKobo,
    merchandiseSubtotalKobo: quote.merchandiseSubtotalKobo,
    storeCount: quote.storeCount,
    isMultiStore: quote.isMultiStore,
    isEligible: quote.isEligible,
    amountRemainingKobo: quote.amountRemainingKobo,
    deliveryFeeKobo: quote.deliveryFeeKobo,
    serviceFeeKobo: quote.serviceFeeKobo,
    totalKobo: quote.totalKobo,
  });
  return shape(left) === shape(right);
}

function formatNaira(amountKobo: number) {
  return formatKoboAsNaira(amountKobo, 0);
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: darkColors.background },
  keyboardLayout: { flex: 1 },
  loadingState: { flex: 1, padding: spacing.lg, alignItems: "center", justifyContent: "center", gap: spacing.sm },
  loadingText: { ...typography.storeBody, color: darkColors.mutedText, textAlign: "center" },
  inlineState: { padding: spacing.lg, alignItems: "center", gap: spacing.sm },
  page: { paddingHorizontal: spacing.md, paddingTop: spacing.xl, paddingBottom: spacing.lg },
  footer: { paddingHorizontal: spacing.md, paddingTop: spacing.xs, paddingBottom: spacing.xs, backgroundColor: darkColors.background },
  sectionTitle: { ...typography.storeSection, color: darkColors.white },
  addressFields: { marginTop: spacing.md, gap: spacing.checkoutFieldGap },
  field: { gap: spacing.xs },
  fieldLabel: { ...typography.storeBody, color: darkColors.mutedText },
  input: { ...typography.input, minHeight: spacing.loginFieldHeight, paddingHorizontal: spacing.md, borderWidth: spacing.progressDotSize / 4, borderColor: darkColors.inputBorder, borderRadius: radius.input, backgroundColor: darkColors.inputSurface, color: darkColors.white },
  addressInput: { height: spacing.checkoutAddressHeight, paddingTop: spacing.sm },
  recipientToggle: { minHeight: spacing.buttonHeight, marginTop: spacing.md, paddingHorizontal: spacing.md, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderRadius: radius.sm, backgroundColor: darkColors.storeSurface },
  recipientToggleText: { ...typography.storeBody, color: darkColors.white },
  pinCard: { marginTop: spacing.md, padding: spacing.md, borderRadius: radius.md, backgroundColor: darkColors.storeSurface, gap: spacing.xs },
  pinTitle: { ...typography.storeBody, color: darkColors.white },
  pinHint: { ...typography.storeCaption, color: darkColors.mutedText },
  pinButton: { minHeight: spacing.buttonHeight, alignItems: "center", justifyContent: "center", borderRadius: radius.round, borderWidth: 1, borderColor: darkColors.primary },
  pinButtonText: { ...typography.button, color: darkColors.primary },
  pinCoordinates: { ...typography.storeCaption, color: darkColors.success },
  mapModal: { flex: 1, padding: spacing.md, gap: spacing.sm, backgroundColor: darkColors.background },
  mapHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  mapTitle: { ...typography.storeSection, color: darkColors.white },
  mapClose: { ...typography.storeBody, color: darkColors.primary },
  mapHint: { ...typography.storeCaption, color: darkColors.mutedText },
  map: { flex: 1, borderRadius: radius.md },
  confirmPin: { minHeight: spacing.buttonHeight, alignItems: "center", justifyContent: "center", borderRadius: radius.round, backgroundColor: darkColors.primary },
  confirmPinText: { ...typography.button, color: darkColors.white },
  paymentHeading: { marginTop: spacing.checkoutSectionTop, marginBottom: spacing.xs },
  comingSoon: { ...typography.storeCaption, marginBottom: spacing.sm, color: darkColors.warning },
  paymentOptions: { gap: spacing.xxs },
  paymentOption: { minHeight: spacing.checkoutPaymentRowHeight, paddingHorizontal: spacing.md, flexDirection: "row", alignItems: "center", gap: spacing.sm, borderRadius: radius.sm, backgroundColor: darkColors.inputSurface },
  radioSelected: { borderColor: darkColors.primary, backgroundColor: darkColors.primary },
  paymentCopy: { flex: 1 },
  paymentLabel: { ...typography.storeBody, color: darkColors.white },
  paymentSubtitle: { ...typography.storeCaption, color: darkColors.mutedText },
  radio: { width: spacing.checkoutRadioSize, height: spacing.checkoutRadioSize, borderWidth: spacing.progressDotSize / 3, borderColor: darkColors.inputBorder, borderRadius: radius.round, backgroundColor: darkColors.white },
  summaryHeading: { marginTop: spacing.checkoutSectionTop, marginBottom: spacing.md },
  summaryCard: { gap: spacing.checkoutCardGap },
  storeQuote: { gap: spacing.xs, padding: spacing.sm, borderRadius: radius.sm, backgroundColor: darkColors.storeSurface },
  storeQuoteHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.xs },
  storeQuoteName: { ...typography.storeBody, flex: 1, color: darkColors.white },
  eligibility: { ...typography.storeCaption, fontFamily: "Poppins_700Bold", fontWeight: "700" },
  eligible: { color: darkColors.success },
  ineligible: { color: darkColors.warning },
  minimumCopy: { ...typography.storeCaption, color: darkColors.mutedText },
  summaryItem: { minHeight: spacing.checkoutOrderImageSize + spacing.xs, padding: spacing.xs, flexDirection: "row", alignItems: "center", gap: spacing.sm, borderRadius: radius.sm, backgroundColor: darkColors.storeCard },
  summaryImage: { width: spacing.checkoutOrderImageSize, height: spacing.checkoutOrderImageSize, borderRadius: radius.sm },
  summaryImageFallback: { width: spacing.checkoutOrderImageSize, height: spacing.checkoutOrderImageSize, borderRadius: radius.sm, backgroundColor: darkColors.inputSurface },
  summaryItemCopy: { flex: 1 },
  summaryItemName: { ...typography.storeBody, color: darkColors.white },
  summaryItemDescription: { ...typography.storeCaption, color: darkColors.mutedText },
  summaryItemPrice: { ...typography.storeBody, color: darkColors.white },
  summaryTotals: { padding: spacing.sm, borderRadius: radius.sm, backgroundColor: darkColors.inputSurface },
  emptySummary: { ...typography.storeCaption, padding: spacing.md, color: darkColors.mutedText },
  summaryDivider: { height: spacing.progressDotSize / 4, marginVertical: spacing.sm, borderStyle: "dotted", borderTopWidth: spacing.progressDotSize / 3, borderColor: darkColors.white },
  summaryRow: { minHeight: spacing.lg, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  summaryLabel: { ...typography.storeBody, color: darkColors.white },
  summaryValue: { ...typography.storeBody, color: darkColors.white },
  totalRow: { minHeight: spacing.xl, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  totalLabel: { ...typography.storeSection, color: darkColors.white },
  totalAmount: { ...typography.storeSection, color: darkColors.primary },
  errorCard: { marginTop: spacing.md, padding: spacing.sm, borderRadius: radius.sm, backgroundColor: darkColors.errorSurface },
  errorText: { ...typography.storeCaption, color: darkColors.error },
  issueText: { ...typography.storeCaption, marginTop: spacing.xs, color: darkColors.white },
  secondaryButton: { minHeight: spacing.buttonHeight, marginTop: spacing.sm, alignItems: "center", justifyContent: "center", borderRadius: radius.round, borderWidth: 1, borderColor: darkColors.primary },
  secondaryButtonText: { ...typography.button, color: darkColors.primary },
  placeOrderButton: { minHeight: spacing.buttonHeight, alignItems: "center", justifyContent: "center", borderRadius: radius.round, backgroundColor: darkColors.primary },
  placeOrderLabel: { ...typography.button, color: darkColors.white },
  disabledButton: { opacity: 0.55 },
  pressed: { opacity: 0.8 },
});
