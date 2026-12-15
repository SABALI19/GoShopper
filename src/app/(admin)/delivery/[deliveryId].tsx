import { useAuth } from "@/features/auth/AuthProvider";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, TextInput, View } from "react-native";
import { Button } from "../../../components/ui/Button";
import { AdminBack, AdminCard, AdminError, AdminLabel, AdminLoading, AdminPage, AdminSection, AdminValue, dateLabel, humanize, money } from "../../../components/admin/AdminUI";
import { adminErrorMessage, assignAdminDelivery, fetchAdminDelivery, fetchAdminDeliveryTracking, fetchAdminRiders, recordLegacyAdminDeliveryPayout, resolveAdminDelivery, type AdminDelivery, type AdminRider } from "../../../features/admin/api";
import type { DeliveryTracking } from "../../../features/orders/api";
import { darkColors, spacing, radius, typography } from "../../../theme";

export default function AdminDeliveryDetails() {
  const { getToken } = useAuth();
  const router = useRouter();
  const { deliveryId } = useLocalSearchParams<{ deliveryId: string }>();
  const [delivery, setDelivery] = useState<AdminDelivery | null>(null);
  const [riders, setRiders] = useState<AdminRider[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [resolutionAction, setResolutionAction] = useState<"redeliver" | "cancel_and_refund">("cancel_and_refund");
  const [faultCategory, setFaultCategory] = useState<"customer" | "rider" | "store" | "unclassified">("unclassified");
  const [resolutionNote, setResolutionNote] = useState("");
  const [selectedRiderId, setSelectedRiderId] = useState("");
  const [handoffConfirmed, setHandoffConfirmed] = useState(false);
  const [restock, setRestock] = useState(false);
  const [buyerContactConfirmed, setBuyerContactConfirmed] = useState(false);
  const [legacyPayoutKobo, setLegacyPayoutKobo] = useState("");
  const [tracking, setTracking] = useState<DeliveryTracking | null>(null);
  const [trackingLoading, setTrackingLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const token = await getToken();
      if (!token) throw new Error("Sign in again.");
      const [current, availableRiders] = await Promise.all([fetchAdminDelivery(token, deliveryId), fetchAdminRiders(token, "approved")]);
      setDelivery(current);
      setBuyerContactConfirmed(Boolean(current.buyerContactedAt));
      if (current.legacyRiderPayoutKobo !== null && current.legacyRiderPayoutKobo !== undefined) setLegacyPayoutKobo(String(current.legacyRiderPayoutKobo));
      setRiders(availableRiders.filter((candidate) => !candidate.isSuspended && !candidate.hasActiveDelivery && (candidate.isOnline || candidate.id === current.failureRiderUserId)));
      setFaultCategory((current.resolvedFaultCategory || current.failureCategory || "unclassified") as "customer" | "rider" | "store" | "unclassified");
      if (current.failureRiderUserId) setSelectedRiderId(current.failureRiderUserId);
      if (current.resolutionAction === "redeliver" || current.resolutionAction === "cancel_and_refund") setResolutionAction(current.resolutionAction);
    } catch (e) { setError(adminErrorMessage(e)); }
    finally { setLoading(false); }
  }, [deliveryId, getToken]);

  const loadTracking = async () => { setTrackingLoading(true); try { const token = await getToken(); if (!token) throw new Error("Sign in again."); setTracking(await fetchAdminDeliveryTracking(token, deliveryId)); } catch (e) { setError(adminErrorMessage(e)); } finally { setTrackingLoading(false); } };

  useEffect(() => { const task = setTimeout(() => void load(), 0); return () => clearTimeout(task); }, [load]);

  const assign = async (rider: AdminRider) => {
    setSaving(true);
    setError("");
    try {
      const token = await getToken();
      if (!token) throw new Error("Sign in again.");
      await assignAdminDelivery(token, deliveryId, rider.id);
      Alert.alert("Rider assigned", `${rider.firstName} ${rider.lastName} was assigned to this delivery.`);
      await load();
    } catch (e) { setError(adminErrorMessage(e)); }
    finally { setSaving(false); }
  };

  const resolve = async (action: "redeliver" | "cancel_and_refund" | "override") => {
    if (!resolutionNote.trim()) { setError("A note is required for every delivery resolution."); return; }
    if (action === "redeliver" && !selectedRiderId) { setError("Choose the rider who will receive the goods."); return; }
    const selectedRider = riders.find((rider) => rider.id === selectedRiderId);
    const handoffRequired = Boolean(delivery?.pickedUpAt && selectedRiderId && selectedRiderId !== delivery.failureRiderUserId);
    if (handoffRequired && !handoffConfirmed) { setError("Confirm the goods handoff to the replacement rider."); return; }
    if (delivery?.buyerContactRequired && !delivery.buyerContactedAt && !buyerContactConfirmed) { setError("Contact the buyer before classifying this recipient delivery issue, then confirm it below."); return; }
    const message = action === "redeliver"
      ? `Redeliver ${delivery?.subOrderNumber} with ${selectedRider?.firstName || "the selected rider"}? Any payout will follow the rider owed under the fault category.`
      : action === "override" ? "Post compensating entries for this override? Existing ledger entries will not be edited."
        : `Cancel ${delivery?.subOrderNumber} and apply the refund policy for the selected fault category?`;
    Alert.alert("Confirm delivery action", message, [
      { text: "Keep delivery", style: "cancel" },
      { text: "Confirm", style: action === "cancel_and_refund" ? "destructive" : "default", onPress: () => { void submitResolution(action); } },
    ]);
  };

  const submitResolution = async (action: "redeliver" | "cancel_and_refund" | "override") => {
    setSaving(true); setError("");
    try {
      const token = await getToken();
      if (!token) throw new Error("Sign in again.");
      const result = await resolveAdminDelivery(token, deliveryId, action, {
        faultCategory, note: resolutionNote.trim(),
        ...((action === "redeliver" || (action === "override" && delivery?.resolutionAction === "redeliver")) ? { riderUserId: selectedRiderId } : {}),
        handoffConfirmed, restock, buyerContactConfirmed,
      });
      Alert.alert("Delivery updated", result.refundAmountKobo > 0 ? `Refund obligation recorded: ${money(result.refundAmountKobo)}.` : "The delivery resolution was recorded.");
      await load();
    } catch (e) { setError(adminErrorMessage(e)); }
    finally { setSaving(false); }
  };

  const recordLegacyPayout = () => {
    const amount = Number(legacyPayoutKobo);
    if (!/^(0|[1-9]\d*)$/.test(legacyPayoutKobo) || !Number.isSafeInteger(amount) || amount < 0 || amount > 10_000_000) { setError("Enter a whole-kobo payout from 0 to 10,000,000."); return; }
    if (!resolutionNote.trim()) { setError("A note is required for the legacy payout."); return; }
    Alert.alert("Confirm legacy rider payout", `Post ${money(amount)} to the recorded rider?`, [
      { text: "Keep in attention", style: "cancel" },
      { text: "Post payout", onPress: () => { void (async () => {
        setSaving(true); setError("");
        try {
          const token = await getToken();
          if (!token) throw new Error("Sign in again.");
          await recordLegacyAdminDeliveryPayout(token, deliveryId, amount, resolutionNote.trim());
          setResolutionNote("");
          await load();
        } catch (e) { setError(adminErrorMessage(e)); }
        finally { setSaving(false); }
      })(); } },
    ]);
  };

  return <AdminPage title="Delivery detail" subtitle={delivery?.parentOrderNumber} refresh={load}>
    <AdminBack onPress={() => router.back()} />
    {loading ? <AdminLoading /> : null}
    {error ? <AdminError message={error} retry={() => void load()} /> : null}
    {delivery ? <>
      <AdminCard>
        <AdminValue accent>{humanize(delivery.status)}</AdminValue>
        <AdminLabel>{delivery.storeName} · {delivery.subOrderNumber}</AdminLabel>
        <AdminLabel>Dispatch round: {delivery.dispatchRound ?? 0}</AdminLabel>
        <AdminLabel>Customer: {delivery.destination?.fullName} · {delivery.destination?.phone}</AdminLabel>
        {delivery.orderingForSomeoneElse ? <AdminLabel>Recipient: {delivery.destination?.fullName} · Ordered by: {delivery.orderedByName || "Buyer"}</AdminLabel> : null}
        <AdminValue>{delivery.destination?.address}</AdminValue>
        {delivery.rider ? <AdminValue>Assigned rider: {delivery.rider.firstName} {delivery.rider.lastName} · {delivery.rider.phone}</AdminValue> : <AdminValue>No assigned rider</AdminValue>}
        {delivery.failureReason ? <AdminLabel>Failure report: {delivery.failureReason}</AdminLabel> : null}
        {delivery.proofVerifiedAt ? <AdminLabel>Proof of delivery: customer code verified {dateLabel(delivery.proofVerifiedAt)}</AdminLabel> : null}
        {delivery.deliveryNotes ? <AdminLabel>Rider notes: {delivery.deliveryNotes}</AdminLabel> : null}
      </AdminCard>

      <AdminSection title="Live rider location" />
      <AdminCard>
        {tracking?.available && tracking.position ? <><AdminLabel>{tracking.approximate ? "Approximate route" : "Live location"} · ETA {tracking.etaSeconds ? `${Math.max(1, Math.round(tracking.etaSeconds / 60))} min` : "updating"}</AdminLabel><AdminLabel>Coordinates {tracking.position.latitude.toFixed(5)}, {tracking.position.longitude.toFixed(5)}</AdminLabel></> : <AdminLabel>{tracking ? "Live location is not available right now." : "Load a fresh tracking snapshot for this delivery."}</AdminLabel>}
        <Button title={trackingLoading ? "Loading location…" : "Refresh tracking"} onPress={() => void loadTracking()} loading={trackingLoading} />
      </AdminCard>

      {["delivered", "cancelled"].includes(delivery.status) && delivery.attentionReason === "legacy_payout_snapshot_missing" && !delivery.legacyPayoutRecordedAt ? <>
        <AdminSection title="Legacy rider payout review" />
        <AdminCard>
          <AdminLabel>No payout snapshot exists. Enter the approved rider payout in integer kobo; it will remain in admin attention until posted.</AdminLabel>
          <TextInput value={legacyPayoutKobo} onChangeText={setLegacyPayoutKobo} keyboardType="number-pad" accessibilityLabel="Legacy rider payout in kobo" placeholder="Amount in kobo" placeholderTextColor={darkColors.placeholder} style={styles.note} />
          <TextInput value={resolutionNote} onChangeText={setResolutionNote} maxLength={500} multiline accessibilityLabel="Required legacy payout audit note" placeholder="Required audit note" placeholderTextColor={darkColors.placeholder} style={styles.note} />
          <Button title="Record rider payout" onPress={recordLegacyPayout} loading={saving} />
        </AdminCard>
      </> : null}

      <AdminSection title={`Dispatch offers (${delivery.offers?.length ?? 0})`} />
      {delivery.offers?.length ? delivery.offers.map((offer, index) => <AdminCard key={`${offer.round}-${offer.sentAt}-${index}`}>
        <AdminValue>Round {offer.round} · {humanize(offer.outcome)}</AdminValue>
        <AdminLabel>Rider: {offer.rider ? `${offer.rider.firstName} ${offer.rider.lastName} · ${offer.rider.phone}` : "Rider details unavailable"}</AdminLabel>
        <AdminLabel>Sent: {dateLabel(offer.sentAt)}</AdminLabel>
        <AdminLabel>Responded: {offer.respondedAt ? dateLabel(offer.respondedAt) : "No response"}</AdminLabel>
        {offer.responseReason ? <AdminLabel>Outcome: {offer.responseReason}</AdminLabel> : null}
      </AdminCard>) : <AdminCard><AdminLabel>No rider offers recorded.</AdminLabel></AdminCard>}

      {delivery.buyerContactRequired ? <AdminCard><AdminLabel>{delivery.buyerContactedAt ? `Buyer contact recorded ${dateLabel(delivery.buyerContactedAt)}.` : "Contact the buyer before classifying this recipient's unreachable-delivery report."}</AdminLabel>{!delivery.buyerContactedAt ? <Pressable onPress={() => setBuyerContactConfirmed((value) => !value)}><AdminLabel>{buyerContactConfirmed ? "☑" : "□"} I contacted the buyer before deciding this case.</AdminLabel></Pressable> : null}</AdminCard> : null}

      {(delivery.status === "failed" || ["awaiting_assignment", "assigned", "accepted", "arrived_at_pickup"].includes(delivery.status) || Boolean(delivery.resolutionAction)) ? <>
        <AdminSection title={delivery.resolutionAction ? "Delivery resolution" : "Resolve delivery"} />
        <AdminCard>
          {delivery.resolutionAction ? <AdminLabel>Current decision: {humanize(delivery.resolutionAction)} · {humanize(delivery.resolvedFaultCategory)}</AdminLabel> : null}
          <AdminLabel>Fault category</AdminLabel>
          <View style={styles.options}>{(["customer", "rider", "store", "unclassified"] as const).map((category) => <Pressable key={category} accessibilityRole="radio" accessibilityState={{ checked: faultCategory === category }} onPress={() => setFaultCategory(category)}><AdminValue accent={faultCategory === category}>{humanize(category)}</AdminValue></Pressable>)}</View>
          {!delivery.resolutionAction ? <>
            <AdminLabel>Action</AdminLabel>
            <View style={styles.options}>{(["redeliver", "cancel_and_refund"] as const).map((action) => <Pressable key={action} accessibilityRole="radio" accessibilityState={{ checked: resolutionAction === action }} onPress={() => setResolutionAction(action)}><AdminValue accent={resolutionAction === action}>{humanize(action)}</AdminValue></Pressable>)}</View>
          </> : null}
          {(!delivery.resolutionAction && resolutionAction === "redeliver") || delivery.resolutionAction === "redeliver" ? <>
            <AdminLabel>Rider receiving the goods</AdminLabel>
            {riders.map((candidate) => <Pressable key={candidate.id} accessibilityRole="radio" accessibilityState={{ checked: selectedRiderId === candidate.id }} onPress={() => setSelectedRiderId(candidate.id)}><AdminValue accent={selectedRiderId === candidate.id}>{candidate.firstName} {candidate.lastName}{candidate.id === delivery.failureRiderUserId ? " · current goods holder" : ""}</AdminValue></Pressable>)}
            {delivery.pickedUpAt && selectedRiderId !== delivery.failureRiderUserId ? <Pressable onPress={() => setHandoffConfirmed((value) => !value)}><AdminLabel>{handoffConfirmed ? "☑" : "□"} I confirm the goods were handed to the selected rider.</AdminLabel></Pressable> : null}
          </> : null}
          {delivery.pickedUpAt ? <Pressable onPress={() => setRestock((value) => !value)}><AdminLabel>{restock ? "☑" : "□"} Restock eligible items (recorded in the audit log).</AdminLabel></Pressable> : null}
          <AdminLabel>Required note</AdminLabel>
          <TextInput value={resolutionNote} onChangeText={setResolutionNote} maxLength={500} multiline accessibilityLabel="Required delivery resolution note" placeholder="Explain this decision" placeholderTextColor={darkColors.placeholder} style={styles.note} />
          {!delivery.resolutionAction ? <Button title={resolutionAction === "redeliver" ? "Confirm redelivery" : "Cancel and refund"} onPress={() => void resolve(resolutionAction)} loading={saving} /> : <Button title="Override financial outcome" onPress={() => void resolve("override")} loading={saving} />}
        </AdminCard>
      </> : null}

      <AdminSection title="Assign or reassign rider" />
      {["awaiting_assignment", "failed", "assigned", "accepted", "arrived_at_pickup"].includes(delivery.status) ? riders.length ? riders.map((rider) => <AdminCard key={rider.id}>
        <AdminValue>{rider.firstName} {rider.lastName}</AdminValue>
        <AdminLabel>{rider.phone} · {rider.vehicleType || "No vehicle"}</AdminLabel>
        <Button title={delivery.rider?.phone === rider.phone ? "Reassign to this rider" : "Assign rider"} onPress={() => void assign(rider)} loading={saving} />
      </AdminCard>) : <AdminCard><AdminValue>No online, available approved riders.</AdminValue></AdminCard> : <AdminCard><AdminValue>Assignment is locked after rider acceptance.</AdminValue></AdminCard>}

      <AdminSection title="Delivery history" />
      {delivery.history?.map((event, index) => <AdminCard key={`${event.createdAt}-${index}`}>
        <AdminValue>{humanize(event.action)}</AdminValue>
        <AdminLabel>{event.actorRole} · {humanize(event.fromStatus)} → {humanize(event.toStatus)}</AdminLabel>
        <AdminLabel>{dateLabel(event.createdAt)}{event.reason ? ` · ${event.reason}` : ""}</AdminLabel>
      </AdminCard>)}
    </> : null}
  </AdminPage>;
}

const styles = {
  options: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: spacing.md, marginVertical: spacing.sm },
  note: { ...typography.storeBody, minHeight: spacing.xxl, color: darkColors.white, backgroundColor: darkColors.inputSurface, borderColor: darkColors.inputBorder, borderWidth: 1, borderRadius: radius.input, padding: spacing.sm, marginVertical: spacing.sm, textAlignVertical: "top" as const },
};
