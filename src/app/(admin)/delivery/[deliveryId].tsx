import { useAuth } from "@/features/auth/AuthProvider";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert } from "react-native";
import { Button } from "../../../components/ui/Button";
import { AdminBack, AdminCard, AdminError, AdminLabel, AdminLoading, AdminPage, AdminSection, AdminValue, dateLabel, humanize } from "../../../components/admin/AdminUI";
import { adminErrorMessage, assignAdminDelivery, fetchAdminDelivery, fetchAdminRiders, type AdminDelivery, type AdminRider } from "../../../features/admin/api";

export default function AdminDeliveryDetails() {
  const { getToken } = useAuth();
  const router = useRouter();
  const { deliveryId } = useLocalSearchParams<{ deliveryId: string }>();
  const [delivery, setDelivery] = useState<AdminDelivery | null>(null);
  const [riders, setRiders] = useState<AdminRider[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const token = await getToken();
      if (!token) throw new Error("Sign in again.");
      const [current, availableRiders] = await Promise.all([fetchAdminDelivery(token, deliveryId), fetchAdminRiders(token, "approved")]);
      setDelivery(current);
      setRiders(availableRiders.filter((candidate) => !candidate.isSuspended && candidate.isOnline && !candidate.hasActiveDelivery));
    } catch (e) { setError(adminErrorMessage(e)); }
    finally { setLoading(false); }
  }, [deliveryId, getToken]);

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
        <AdminValue>{delivery.destination?.address}</AdminValue>
        {delivery.rider ? <AdminValue>Assigned rider: {delivery.rider.firstName} {delivery.rider.lastName} · {delivery.rider.phone}</AdminValue> : <AdminValue>No assigned rider</AdminValue>}
        {delivery.failureReason ? <AdminLabel>Failure report: {delivery.failureReason}</AdminLabel> : null}
        {delivery.proofVerifiedAt ? <AdminLabel>Proof of delivery: customer code verified {dateLabel(delivery.proofVerifiedAt)}</AdminLabel> : null}
        {delivery.deliveryNotes ? <AdminLabel>Rider notes: {delivery.deliveryNotes}</AdminLabel> : null}
      </AdminCard>

      <AdminSection title={`Dispatch offers (${delivery.offers?.length ?? 0})`} />
      {delivery.offers?.length ? delivery.offers.map((offer, index) => <AdminCard key={`${offer.round}-${offer.sentAt}-${index}`}>
        <AdminValue>Round {offer.round} · {humanize(offer.outcome)}</AdminValue>
        <AdminLabel>Rider: {offer.rider ? `${offer.rider.firstName} ${offer.rider.lastName} · ${offer.rider.phone}` : "Rider details unavailable"}</AdminLabel>
        <AdminLabel>Sent: {dateLabel(offer.sentAt)}</AdminLabel>
        <AdminLabel>Responded: {offer.respondedAt ? dateLabel(offer.respondedAt) : "No response"}</AdminLabel>
        {offer.responseReason ? <AdminLabel>Outcome: {offer.responseReason}</AdminLabel> : null}
      </AdminCard>) : <AdminCard><AdminLabel>No rider offers recorded.</AdminLabel></AdminCard>}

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
