import { useAuth } from "@/features/auth/AuthProvider";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { AppState, Text } from "react-native";
import { AdminCard, AdminError, AdminFilters, AdminLabel, AdminLoading, AdminPage, AdminValue, humanize } from "../../../components/admin/AdminUI";
import { adminErrorMessage, fetchAdminDeliveries, type AdminDelivery } from "../../../features/admin/api";
import { DELIVERY_STATUSES } from "../../../features/deliveries/statuses";

const filters = [
  { label: "All", value: "all" },
  { label: "Attention", value: "attention" },
  { label: "Needs assignment", value: "needs-assignment" },
  { label: "Unassigned", value: "unassigned" },
  ...DELIVERY_STATUSES.map((value) => ({ label: value.replaceAll("_", " "), value })),
];

export default function AdminDeliveries() {
  const { getToken } = useAuth();
  const router = useRouter();
  const [status, setStatus] = useState("unassigned");
  const [rows, setRows] = useState<AdminDelivery[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const token = await getToken();
      if (!token) throw new Error("Sign in again.");
      const result = await fetchAdminDeliveries(token, { status });
      setRows(Array.isArray(result.deliveries) ? result.deliveries : []);
    } catch (caught) {
      setError(adminErrorMessage(caught));
    } finally {
      setLoading(false);
    }
  }, [getToken, status]);

  useFocusEffect(useCallback(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    let foreground = AppState.currentState === "active";
    const schedule = () => {
      if (timer) clearInterval(timer);
      timer = foreground ? setInterval(() => void load(), 30_000) : undefined;
    };
    void load();
    schedule();
    const listener = AppState.addEventListener("change", (state) => {
      foreground = state === "active";
      schedule();
      if (foreground) void load();
    });
    return () => { if (timer) clearInterval(timer); listener.remove(); };
  }, [load]));

  return <AdminPage title="Delivery operations" subtitle="Dispatch assignments and delivery history." refresh={load}>
    <AdminFilters options={filters} selected={status} onSelect={setStatus} />
    {loading ? <AdminLoading label="Loading deliveries…" /> : null}
    {error ? <AdminError message={error} retry={() => void load()} /> : null}
    {!loading && !error && rows.length === 0 ? <AdminCard><AdminValue>No deliveries in this view.</AdminValue></AdminCard> : rows.map((delivery) =>
      <AdminCard key={delivery.id} onPress={() => router.push(`/(admin)/delivery/${delivery.id}` as never)}>
        <AdminValue accent>{delivery.parentOrderNumber} · {humanize(delivery.status)}</AdminValue>
        <AdminLabel>{delivery.storeName} · {delivery.subOrderNumber}</AdminLabel>
        <Text>{delivery.rider ? `Rider: ${delivery.rider.firstName} ${delivery.rider.lastName} · ${delivery.rider.phone}` : "No rider assigned"}</Text>
        {delivery.attentionNeeded ? <AdminLabel>Attention: {humanize(delivery.attentionReason || "needs review")}</AdminLabel> : null}
        {delivery.failureReasonCode ? <AdminLabel>Failure: {humanize(delivery.failureReasonCode)} · {delivery.failureCategory}</AdminLabel> : delivery.failureReason ? <AdminLabel>Failure: {delivery.failureReason}</AdminLabel> : null}
      </AdminCard>,
    )}
  </AdminPage>;
}

export function ErrorBoundary({ retry }: { error: Error; retry: () => void }) {
  return <AdminPage title="Delivery operations" subtitle="Dispatch assignments and delivery history."><AdminError message="This delivery screen hit a display error. Please retry." retry={retry} /></AdminPage>;
}
