import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useAuth } from "@/features/auth/AuthProvider";
import { AdminCard, AdminEmpty, AdminError, AdminFilters, AdminLabel, AdminLoading, AdminPage, AdminValue, humanize, money, dateLabel } from "../../../components/admin/AdminUI";
import { adminErrorMessage, fetchAdminPaymentTransactions, type AdminPaymentTransaction } from "../../../features/admin/api";
import { darkColors, spacing, typography } from "../../../theme";

const statuses = ["", "needs_refund", "succeeded", "initialized", "initializing", "failed", "abandoned", "expired"];
export default function AdminTransactionsScreen() {
  const { getToken } = useAuth(); const router = useRouter();
  const [items, setItems] = useState<AdminPaymentTransaction[]>([]); const [status, setStatus] = useState(""); const [needsRefund, setNeedsRefund] = useState(false);
  const [page, setPage] = useState(1); const [total, setTotal] = useState(0); const [loading, setLoading] = useState(true); const [error, setError] = useState("");
  const load = useCallback(async (nextPage = page) => { setLoading(true); setError(""); try { const token = await getToken(); if (!token) throw new Error("Sign in again to view transactions."); const result = await fetchAdminPaymentTransactions(token, { page: nextPage, limit: 20, status, needs_refund: needsRefund }); setItems(result.transactions); setPage(result.page); setTotal(result.total); } catch (e) { setError(adminErrorMessage(e)); } finally { setLoading(false); } }, [getToken, needsRefund, page, status]);
  useFocusEffect(useCallback(() => { void load(1); }, [load]));
  return <AdminPage title="Payment transactions" subtitle="Read-only payment records and refund review." refresh={() => load()}>
    <AdminFilters options={statuses.map(value => ({ label: value ? humanize(value) : "All statuses", value }))} selected={status} onSelect={value => { setPage(1); setStatus(value); }} />
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: needsRefund }} onPress={() => { setPage(1); setNeedsRefund(value => !value); }} style={styles.checkbox}><Text style={styles.checkboxText}>{needsRefund ? "☑" : "☐"} Needs refund</Text></Pressable>
    {loading ? <AdminLoading label="Loading payment transactions…"/> : null}{error ? <AdminError message={error} retry={() => void load()}/> : null}
    {!loading && !error && !items.length ? <AdminEmpty icon="search" title="No payment transactions" description="No transactions match these filters."/> : null}
    {items.map(item => <AdminCard key={item.reference} onPress={() => router.push({ pathname: "/(admin)/transactions/[reference]", params: { reference: item.reference } } as never)}>
      <View style={styles.row}><View style={styles.flex}><AdminValue accent>{item.reference}</AdminValue><AdminLabel>Order {item.orderReference}</AdminLabel></View><Text style={[styles.status, item.status === "needs_refund" && styles.warning]}>{humanize(item.status)}</Text></View>
      <View style={styles.row}><AdminValue>{money(item.amountKobo)}</AdminValue><AdminLabel>{item.simulated ? "Simulated" : "Paystack"} · {dateLabel(item.createdAt)}</AdminLabel></View>
    </AdminCard>)}
    {!loading && !error && total > 20 ? <View style={styles.pagination}><Text onPress={() => page > 1 && void load(page - 1)} style={[styles.pageAction, page <= 1 && styles.muted]}>Previous</Text><AdminLabel>Page {page}</AdminLabel><Text onPress={() => page * 20 < total && void load(page + 1)} style={[styles.pageAction, page * 20 >= total && styles.muted]}>Next</Text></View> : null}
  </AdminPage>;
}

const styles = StyleSheet.create({ checkbox: { paddingVertical: spacing.xs }, checkboxText: { ...typography.storeCaption, color: darkColors.primary }, row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm }, flex: { flex: 1 }, status: { ...typography.storeCaption, color: darkColors.white }, warning: { color: darkColors.warning }, pagination: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: spacing.sm }, pageAction: { ...typography.storeCaption, color: darkColors.primary }, muted: { color: darkColors.mutedText } });
