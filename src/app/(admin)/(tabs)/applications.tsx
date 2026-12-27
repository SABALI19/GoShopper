import { useAuth } from "@/features/auth/AuthProvider";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AdminEmpty, AdminError } from "../../../components/admin/AdminUI";
import { GoShopperBag } from "../../../components/GoShopperBag";
import { Icon, type IconName } from "../../../components/ui/Icon";
import { SectionCard, SkeletonCard, StatusChip } from "../../../components/ui/WorkflowComponents";
import { fetchAdminApplications, type AdminApplication } from "../../../features/admin/api";
import { darkColors, radius, spacing, typography } from "../../../theme";

const applicationTypes = [
  { label: "All", value: "" },
  { label: "Supermarkets", value: "supermarket" },
  { label: "Riders", value: "rider" },
];
const applicationStatuses = [
  { label: "All statuses", value: "" },
  { label: "Pending review", value: "pending_review" },
  { label: "Under review", value: "under_review" },
  { label: "Needs information", value: "needs_information" },
  { label: "Approved", value: "approved" },
  { label: "Rejected", value: "rejected" },
  { label: "Withdrawn", value: "withdrawn" },
];
const pageSize = 20;

export default function AdminApplicationsScreen() {
  const router = useRouter();
  const { getToken } = useAuth();
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [items, setItems] = useState<AdminApplication[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [pageError, setPageError] = useState(false);
  const requestVersion = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query]);

  const loadFirstPage = useCallback(async (isRefresh = false) => {
    const version = ++requestVersion.current;
    setError("");
    setPageError(false);
    setLoadingMore(false);
    if (isRefresh) setRefreshing(true);
    else {
      setLoading(true);
      setItems([]);
      setTotal(0);
    }
    try {
      const token = await getToken();
      if (!token) throw new Error("Your session could not be verified.");
      const result = await fetchAdminApplications(token, { type, status, q: debouncedQuery, page: 1, limit: pageSize });
      if (version !== requestVersion.current) return;
      setItems(result.applications);
      setTotal(result.total);
      setPage(result.page);
    } catch {
      if (version === requestVersion.current) {
        setError("Could not load applications. Check your connection and try again.");
      }
    } finally {
      if (version === requestVersion.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [debouncedQuery, getToken, status, type]);

  useFocusEffect(useCallback(() => {
    void loadFirstPage();
  }, [loadFirstPage]));

  const loadMore = useCallback(async () => {
    if (loading || refreshing || loadingMore || error || items.length >= total) return;
    const version = requestVersion.current;
    const nextPage = page + 1;
    setLoadingMore(true);
    setPageError(false);
    try {
      const token = await getToken();
      if (!token) throw new Error("Your session could not be verified.");
      const result = await fetchAdminApplications(token, { type, status, q: debouncedQuery, page: nextPage, limit: pageSize });
      if (version !== requestVersion.current) return;
      setItems((current) => [...current, ...result.applications]);
      setTotal(result.total);
      setPage(result.page);
    } catch {
      if (version === requestVersion.current) setPageError(true);
    } finally {
      if (version === requestVersion.current) setLoadingMore(false);
    }
  }, [debouncedQuery, error, getToken, items.length, loading, loadingMore, page, refreshing, status, total, type]);

  const hasActiveFilters = Boolean(type || status || query.trim());
  const clearFilters = () => {
    setType("");
    setStatus("");
    setQuery("");
    setSearchOpen(false);
  };

  return (
    <SafeAreaView edges={["top"]} style={styles.screen}>
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <View style={styles.brandMark}><GoShopperBag size={spacing.lg} /></View>
          <View style={styles.headerText}>
            <Text style={styles.title} numberOfLines={1}>Applications</Text>
            <Text style={styles.subtitle} numberOfLines={1}>Supermarket &amp; rider review queue</Text>
          </View>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={searchOpen ? "Close application search" : "Search applications"} accessibilityState={{ expanded: searchOpen }} onPress={() => setSearchOpen((open) => !open)} style={styles.searchToggle}>
          <Icon name={searchOpen ? "close" : "search"} size={spacing.md} color={darkColors.white} />
        </Pressable>
        {searchOpen ? (
          <View style={styles.searchBox}>
            <Icon name="search" size={spacing.md} color={darkColors.mutedText} />
            <TextInput accessibilityLabel="Search by business, applicant, or reference" autoCapitalize="none" value={query} onChangeText={setQuery} placeholder="Search name or APP- reference..." placeholderTextColor={darkColors.placeholder} style={styles.searchInput} returnKeyType="search" />
            {query ? <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={spacing.xs} onPress={() => setQuery("")}><Icon name="close" size={spacing.sm} color={darkColors.mutedText} /></Pressable> : null}
          </View>
        ) : null}
      </View>

      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <ApplicationCard application={item} onPress={() => router.push({ pathname: "/(admin)/application/[applicationId]", params: { applicationId: item.id } } as never)} />}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        onEndReached={() => void loadMore()}
        onEndReachedThreshold={0.45}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadFirstPage(true)} colors={[darkColors.primary]} tintColor={darkColors.primary} />}
        ListHeaderComponent={
          <>
            <View style={styles.filterGroup}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.typeFilters} accessibilityLabel="Filter by application type">
                {applicationTypes.map((option) => <FilterChip key={option.value || "all-types"} label={option.label} selected={type === option.value} onPress={() => setType(option.value)} />)}
              </ScrollView>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.statusFilters} accessibilityLabel="Filter by application status">
                {applicationStatuses.map((option) => <FilterChip key={option.value || "all-statuses"} label={option.label} selected={status === option.value} onPress={() => setStatus(option.value)} compact />)}
              </ScrollView>
            </View>
            <Text style={styles.resultCount}>{total} {total === 1 ? "application" : "applications"}</Text>
            {error ? <AdminError message={error} retry={() => void loadFirstPage()} /> : null}
          </>
        }
        ListEmptyComponent={loading ? <View style={styles.skeletonList} accessibilityLabel="Loading applications">{[0, 1, 2].map((key) => <SkeletonCard key={key} variant="application" lines={2} />)}</View> : error ? null : <View style={styles.emptyWrap}><AdminEmpty icon="search" title={hasActiveFilters ? "No applications match these filters" : "No applications found"} description={hasActiveFilters ? "Clear or change the filters to see more applications." : "Applications will appear here when they are submitted."} />{hasActiveFilters ? <Pressable accessibilityRole="button" accessibilityLabel="Clear application filters" onPress={clearFilters} style={styles.clearButton}><Text style={styles.clearButtonText}>Clear filters</Text></Pressable> : null}</View>}
        ListFooterComponent={loadingMore ? <View style={styles.footerLoading}><SkeletonCard variant="application" lines={2} /></View> : pageError ? <Pressable accessibilityRole="button" onPress={() => void loadMore()} style={styles.loadMoreRetry}><Text style={styles.loadMoreRetryText}>Could not load more. Tap to retry.</Text></Pressable> : null}
      />
    </SafeAreaView>
  );
}

function FilterChip({ label, selected, onPress, compact = false }: { label: string; selected: boolean; onPress: () => void; compact?: boolean }) {
  return (
    <Pressable accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected }} onPress={onPress} style={[styles.filterChip, compact && styles.compactFilterChip, selected ? (compact ? styles.statusChipSelected : styles.typeChipSelected) : styles.filterChipInactive]}>
      <Text style={[styles.filterText, compact && styles.compactFilterText, selected ? styles.filterTextSelected : styles.filterTextInactive]}>{label}</Text>
    </Pressable>
  );
}

function ApplicationCard({ application, onPress }: { application: AdminApplication; onPress: () => void }) {
  const name = String(application.data.businessName || application.data.fullName || "Applicant");
  const typeLabel = application.type === "supermarket" ? "Supermarket" : "Rider";
  const icon: IconName = application.type === "supermarket" ? "store" : "bike";
  const label = `${name}, ${typeLabel}, ${humanize(application.status)}, reference ${application.reference}, submitted ${submittedDate(application.createdAt)}`;
  const statusTone = applicationStatusTone(application.status);
  const cardStyle = application.status === "pending_review" ? styles.pendingCard : application.status === "needs_information" ? styles.needsInformationCard : styles.neutralCard;

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => pressed ? styles.cardPressed : undefined}>
      <SectionCard style={[styles.applicationCard, cardStyle]}>
        <View style={styles.cardHeading}>
          <View style={styles.cardIdentity}>
            <Text accessibilityRole="header" numberOfLines={2} style={styles.applicantName}>{name}</Text>
            <View style={styles.typeRow}><Icon name={icon} size={spacing.sm} color={application.status === "pending_review" ? darkColors.primaryText : darkColors.mutedText} /><Text style={styles.typeText}>{typeLabel}</Text></View>
          </View>
          <StatusChip label={humanize(application.status)} tone={statusTone} variant="application" />
        </View>
        <View style={[styles.cardMeta, application.status === "pending_review" && styles.pendingDivider, application.status === "needs_information" && styles.needsInformationDivider]}>
          <Text numberOfLines={1} style={[styles.reference, application.status === "pending_review" && styles.emphasizedMeta]}>{application.reference}</Text>
          <Text numberOfLines={1} style={[styles.submitted, application.status === "pending_review" && styles.emphasizedMeta]}>{`Submitted ${submittedDate(application.createdAt)}`}</Text>
        </View>
      </SectionCard>
    </Pressable>
  );
}

function applicationStatusTone(status: string): "pending" | "applicationWarning" | "info" | "success" | "error" | "neutral" {
  if (status === "pending_review") return "pending";
  if (status === "needs_information") return "applicationWarning";
  if (status === "under_review") return "info";
  if (status === "approved") return "success";
  if (status === "rejected" || status === "withdrawn") return "error";
  return "neutral";
}

function submittedDate(value?: string) {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat("en-NG", { month: "short", day: "numeric", year: "numeric", timeZone: "Africa/Lagos" }).format(date);
}

function humanize(value?: string) {
  return (value || "Unknown status").replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: darkColors.background },
  header: { paddingHorizontal: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.md, flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", columnGap: spacing.md, rowGap: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: darkColors.border, backgroundColor: darkColors.background },
  brandRow: { minWidth: 0, flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.sm },
  brandMark: { width: spacing.xl + spacing.xs, height: spacing.xl + spacing.xs, flexShrink: 0, alignItems: "center", justifyContent: "center", borderRadius: radius.sm, backgroundColor: darkColors.primary },
  headerText: { flex: 1, minWidth: 0 },
  title: { ...typography.storeTitle, fontSize: 22, lineHeight: 28, color: darkColors.white },
  subtitle: { ...typography.storeCaption, color: darkColors.mutedText },
  searchToggle: { width: spacing.xl + spacing.xs, height: spacing.xl + spacing.xs, flexShrink: 0, alignItems: "center", justifyContent: "center", borderRadius: radius.sm, borderWidth: 1, borderColor: darkColors.border, backgroundColor: darkColors.surface },
  searchBox: { width: "100%", minHeight: spacing.xl + spacing.xs, paddingHorizontal: spacing.sm, flexDirection: "row", alignItems: "center", gap: spacing.xs, borderRadius: radius.input, borderWidth: 1, borderColor: darkColors.border, backgroundColor: darkColors.surface },
  searchInput: { ...typography.input, flex: 1, color: darkColors.white, paddingVertical: spacing.xs },
  listContent: { paddingHorizontal: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.xxl },
  filterGroup: { gap: spacing.xs },
  typeFilters: { gap: spacing.xs, paddingRight: spacing.md },
  statusFilters: { gap: spacing.xs, paddingRight: spacing.md },
  filterChip: { minHeight: spacing.xl + spacing.xs, paddingHorizontal: spacing.md, justifyContent: "center", alignItems: "center", borderRadius: radius.round, borderWidth: 1 },
  compactFilterChip: { minHeight: spacing.xl, paddingHorizontal: spacing.sm },
  filterChipInactive: { borderColor: darkColors.border, backgroundColor: darkColors.background },
  typeChipSelected: { borderColor: darkColors.primary, backgroundColor: darkColors.primary },
  statusChipSelected: { borderColor: darkColors.border, backgroundColor: darkColors.surface },
  filterText: { ...typography.storeCaption },
  compactFilterText: { fontSize: 11 },
  filterTextSelected: { color: darkColors.dark, fontFamily: "Poppins_500Medium" },
  filterTextInactive: { color: darkColors.mutedText },
  resultCount: { ...typography.storeCaption, color: darkColors.mutedText, marginTop: spacing.md, marginBottom: spacing.sm },
  applicationCard: { marginBottom: spacing.sm, gap: spacing.sm, backgroundColor: darkColors.surface, borderColor: darkColors.border, padding: spacing.md },
  pendingCard: { backgroundColor: darkColors.primaryContainer, borderColor: darkColors.primary },
  needsInformationCard: { backgroundColor: darkColors.warningSurface, borderColor: darkColors.warning },
  neutralCard: { backgroundColor: darkColors.surface, borderColor: darkColors.border },
  cardPressed: { opacity: 0.82 },
  cardHeading: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: spacing.sm },
  cardIdentity: { flex: 1, minWidth: 0, gap: spacing.xxs },
  applicantName: { ...typography.storeSection, color: darkColors.white },
  typeRow: { minHeight: spacing.md, flexDirection: "row", alignItems: "center", gap: spacing.xs },
  typeText: { ...typography.storeCaption, color: darkColors.mutedText },
  cardMeta: { minHeight: spacing.lg, paddingTop: spacing.xs, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: darkColors.border },
  pendingDivider: { borderTopColor: darkColors.primary },
  needsInformationDivider: { borderTopColor: darkColors.warning },
  reference: { ...typography.storeCaption, fontFamily: "monospace", color: darkColors.mutedText, flexShrink: 1 },
  submitted: { ...typography.storeCaption, color: darkColors.mutedText, textAlign: "right", flexShrink: 1 },
  emphasizedMeta: { color: darkColors.primaryText },
  skeletonList: { gap: spacing.sm },
  emptyWrap: { minHeight: spacing.xxl * 3, alignItems: "center", justifyContent: "center", gap: spacing.md },
  clearButton: { minHeight: spacing.buttonHeight, paddingHorizontal: spacing.md, alignItems: "center", justifyContent: "center", borderRadius: radius.button, borderWidth: 1, borderColor: darkColors.border, backgroundColor: darkColors.surface },
  clearButtonText: { ...typography.storeBody, color: darkColors.white },
  footerLoading: { marginTop: spacing.xs },
  loadMoreRetry: { minHeight: spacing.buttonHeight, alignItems: "center", justifyContent: "center" },
  loadMoreRetryText: { ...typography.storeCaption, color: darkColors.primaryText },
});
