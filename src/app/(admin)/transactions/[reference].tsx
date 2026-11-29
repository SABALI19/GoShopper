import { useCallback, useState } from "react";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useAuth } from "@/features/auth/AuthProvider";
import { AdminBack, AdminCard, AdminError, AdminLabel, AdminLoading, AdminPage, AdminValue, dateLabel, humanize, money } from "../../../components/admin/AdminUI";
import { adminErrorMessage, fetchAdminPaymentTransaction, type AdminPaymentTransaction } from "../../../features/admin/api";

export default function AdminTransactionDetailScreen() {
  const { reference } = useLocalSearchParams<{ reference?: string }>(); const { getToken } = useAuth(); const router = useRouter();
  const [transaction, setTransaction] = useState<AdminPaymentTransaction | null>(null); const [loading, setLoading] = useState(true); const [error, setError] = useState("");
  const load = useCallback(async () => { if (!reference) return; setLoading(true); setError(""); try { const token = await getToken(); if (!token) throw new Error("Sign in again to view this transaction."); setTransaction(await fetchAdminPaymentTransaction(token, reference)); } catch (e) { setError(adminErrorMessage(e)); } finally { setLoading(false); } }, [getToken, reference]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  return <AdminPage title="Payment transaction" subtitle={reference || "Transaction details"} refresh={load}>
    <AdminBack onPress={() => router.back()}/>{loading ? <AdminLoading label="Loading transaction…"/> : null}{error ? <AdminError message={error} retry={() => void load()}/> : null}
    {transaction ? <AdminCard>
      <AdminLabel>Reference</AdminLabel><AdminValue accent>{transaction.reference}</AdminValue>
      <AdminLabel>Order reference</AdminLabel><AdminValue>{transaction.orderReference}</AdminValue>
      {transaction.orderId ? <><AdminLabel>Order ID</AdminLabel><AdminValue>{transaction.orderId}</AdminValue></> : null}
      <AdminLabel>Amount</AdminLabel><AdminValue>{money(transaction.amountKobo)} {transaction.currency}</AdminValue>
      <AdminLabel>Status</AdminLabel><AdminValue>{humanize(transaction.status)}</AdminValue>
      <AdminLabel>Mode</AdminLabel><AdminValue>{transaction.simulated ? "Simulated" : "Paystack"}</AdminValue>
      <AdminLabel>Created</AdminLabel><AdminValue>{dateLabel(transaction.createdAt)}</AdminValue>
      <AdminLabel>Updated</AdminLabel><AdminValue>{dateLabel(transaction.updatedAt)}</AdminValue>
      <AdminLabel>Initialized</AdminLabel><AdminValue>{dateLabel(transaction.initializedAt || undefined)}</AdminValue>
      <AdminLabel>Last checked</AdminLabel><AdminValue>{dateLabel(transaction.statusCheckedAt || undefined)}</AdminValue>
      <AdminLabel>Expires</AdminLabel><AdminValue>{dateLabel(transaction.expiresAt || undefined)}</AdminValue>
      {transaction.status === "needs_refund" ? <AdminLabel>This payment needs refund review. Refund execution is not available here.</AdminLabel> : null}
    </AdminCard> : null}
  </AdminPage>;
}
