import { useAuth } from "@/features/auth/AuthProvider";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, StyleSheet, Text, TextInput, View } from "react-native";
import { AdminBack, AdminCard, AdminError, AdminLabel, AdminLoading, AdminPage, AdminSection, AdminValue, dateLabel, humanize } from "../../../components/admin/AdminUI";
import { Button } from "../../../components/ui/Button";
import { adminErrorMessage, decideAdminApplication, fetchAdminApplication, type AdminApplication, type AdminApplicationAudit } from "../../../features/admin/api";
import { darkColors, radius, spacing, typography } from "../../../theme";

type Decision = "under_review" | "needs_information" | "approved" | "rejected";

export default function AdminApplicationDetails() {
  const { applicationId } = useLocalSearchParams<{ applicationId: string }>();
  const router = useRouter();
  const { getToken } = useAuth();
  const [application, setApplication] = useState<AdminApplication | null>(null);
  const [audit, setAudit] = useState<AdminApplicationAudit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const token = await getToken();
      if (!token) throw new Error("Your session could not be verified. Sign in again.");
      const result = await fetchAdminApplication(token, applicationId);
      setApplication(result.application);
      setAudit(result.audit);
    } catch (e) {
      setError(adminErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [applicationId, getToken]);

  useEffect(() => {
    const task = setTimeout(() => void load(), 0);
    return () => clearTimeout(task);
  }, [load]);

  const persist = async (decision: Decision) => {
    if (!application) return;
    setBusy(true);
    try {
      const token = await getToken();
      if (!token) throw new Error("Sign in again.");
      const result = await decideAdminApplication(token, application.id, decision, reason.trim(), notes.trim());
      await load();
      const title = decision === "approved" ? "Application approved" : decision === "rejected" ? "Application rejected" : decision === "needs_information" ? "Information requested" : "Application under review";
      const message = decision === "approved" ? application.type === "supermarket" ? "The supermarket account is approved and its store has been created. The store owner can now sign in to the supermarket app." : "The rider account is approved and can access rider features." : decision === "rejected" ? "The application is closed and the applicant will see the decision in their application status." : decision === "needs_information" ? "The application is waiting for the applicant to provide the requested information." : "The application has been moved to review.";
      Alert.alert(title, result.application.reference ? `${result.application.reference}\n\n${message}` : message);
    } catch (e) {
      Alert.alert("Could not update application", adminErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const decide = (decision: Decision) => {
    if (!application) return;
    if (["approved", "rejected", "withdrawn"].includes(application.status)) {
      Alert.alert("Application already closed", `This application is already ${humanize(application.status)}.`);
      return;
    }
    if (["needs_information", "rejected"].includes(decision) && !reason.trim()) {
      Alert.alert("Add a reason", "Enter applicant feedback before requesting information or rejecting.");
      return;
    }
    if (decision === "approved") {
      Alert.alert("Approve application?", application.type === "supermarket" ? "This approves the supermarket account and creates its store. The store remains closed to orders until opened by its owner." : "This grants the rider role and approved rider profile.", [
        { text: "Cancel", style: "cancel" },
        { text: "Approve", onPress: () => void persist(decision) },
      ]);
      return;
    }
    void persist(decision);
  };

  const closed = Boolean(application && ["approved", "rejected", "withdrawn"].includes(application.status));

  return (
    <AdminPage title="Application details" refresh={load}>
      <AdminBack onPress={() => router.back()} />
      {loading ? <AdminLoading label="Loading application…" /> : null}
      {error ? <AdminError message={error} retry={() => void load()} /> : null}
      {application ? <>
        <AdminCard>
          <AdminValue accent>{application.reference}</AdminValue>
          <AdminValue>{humanize(application.type)} · {humanize(application.status)}</AdminValue>
          <AdminLabel>Submitted {dateLabel(application.createdAt)}</AdminLabel>
          <AdminSection title="Applicant information" />
          {Object.entries(application.data).map(([key, value]) => <View key={key} style={styles.row}><AdminLabel>{humanize(key)}</AdminLabel><Text style={styles.value}>{Array.isArray(value) ? value.join(", ") : String(value || "—")}</Text></View>)}
          {application.feedback ? <><AdminSection title="Applicant feedback" /><AdminValue>{application.feedback}</AdminValue></> : null}
          {application.reviewerNotes ? <><AdminSection title="Internal reviewer notes" /><AdminValue>{application.reviewerNotes}</AdminValue></> : null}
          {!closed ? <>
            <AdminSection title="Review decision" />
            <TextInput value={reason} onChangeText={setReason} placeholder="Reviewer feedback / decision reason" placeholderTextColor={darkColors.placeholder} multiline style={styles.input} />
            <TextInput value={notes} onChangeText={setNotes} placeholder="Internal reviewer notes (admin only)" placeholderTextColor={darkColors.placeholder} multiline style={styles.input} />
            <View style={styles.actions}>
              {application.status !== "under_review" ? <Button title="Review" disabled={busy} onPress={() => decide("under_review")} /> : null}
              <Button title="Request info" disabled={busy} onPress={() => decide("needs_information")} />
              <Button title="Reject" disabled={busy} onPress={() => decide("rejected")} />
              <Button title={busy ? "Working…" : "Approve"} disabled={busy} onPress={() => decide("approved")} />
            </View>
          </> : <AdminLabel>This application is closed. Its final status is {humanize(application.status)}.</AdminLabel>}
          <AdminSection title="Application history" />
          {application.history.map((entry, index) => <Text key={`${entry.status}-${index}`} style={styles.event}>{humanize(entry.status)} · {dateLabel(entry.createdAt)}{entry.message ? ` — ${entry.message}` : ""}</Text>)}
        </AdminCard>
        <AdminSection title="Admin audit trail" />
        {audit.map((entry, index) => <AdminCard key={`${entry.createdAt}-${index}`}><AdminValue>{humanize(entry.action)}</AdminValue><AdminLabel>Admin {entry.actorUserId} · {dateLabel(entry.createdAt)}</AdminLabel>{entry.reason ? <Text style={styles.event}>{entry.reason}</Text> : null}</AdminCard>)}
      </> : null}
    </AdminPage>
  );
}

const styles = StyleSheet.create({
  row: { paddingVertical: spacing.xs, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: darkColors.border },
  value: { ...typography.storeBody, color: darkColors.white, marginTop: spacing.xxs },
  event: { ...typography.storeCaption, color: darkColors.mutedText, marginTop: spacing.xs },
  input: { minHeight: spacing.xxl, padding: spacing.sm, marginTop: spacing.sm, borderWidth: 1, borderColor: darkColors.border, borderRadius: radius.input, color: darkColors.white, backgroundColor: darkColors.surface, textAlignVertical: "top" },
  actions: { gap: spacing.xs, marginVertical: spacing.sm },
});
