import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CustomerBrandHeader } from "../../../components/navigation/CustomerBrandHeader";
import { Button } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Icon } from "../../../components/ui/Icon";
import { RefreshableScrollView } from "../../../components/ui/RefreshableScrollView";
import { SectionCard, StatusChip } from "../../../components/ui/WorkflowComponents";
import { StoreCard } from "../../../components/ui/StoreCard";
import { openVoiceSearchSettings, VoiceSearchButton, type VoiceSearchState } from "../../../components/ui/VoiceSearchButton";
import { fetchStorePage } from "../../../features/stores/api";
import type { StoreInfo } from "../../../features/stores/data";
import { darkColors, radius, spacing, typography } from "../../../theme";

const pageSize = 24;
const searchDebounceMs = 300;

export default function StoresScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [stores, setStores] = useState<StoreInfo[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [isApproximate, setIsApproximate] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [voiceState, setVoiceState] = useState<VoiceSearchState>({ listening: false });
  const [voiceInterim, setVoiceInterim] = useState(false);
  const requestSequence = useRef(0);
  const searchRef = useRef(search);
  const voiceActiveRef = useRef(false);
  const searchBeforeVoiceRef = useRef(search);

  useEffect(() => {
    if (voiceInterim) return;
    if (search.trim() === debouncedSearch) return;
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), searchDebounceMs);
    return () => clearTimeout(timer);
  }, [debouncedSearch, search, voiceInterim]);

  const onSearchChange = (value: string) => {
    searchRef.current = value;
    setVoiceInterim(false);
    setIsApproximate(false);
    setSearch(value);
  };

  const onInterimVoiceResult = (text: string) => {
    searchRef.current = text;
    setVoiceInterim(true);
    setSearch(text);
  };

  const onFinalVoiceResult = (text: string) => {
    searchRef.current = text;
    setVoiceInterim(false);
    setIsApproximate(false);
    setSearch(text);
  };

  const onVoiceStateChange = useCallback((state: VoiceSearchState) => {
    setVoiceState(state);
    if (state.listening && !voiceActiveRef.current) {
      voiceActiveRef.current = true;
      searchBeforeVoiceRef.current = searchRef.current;
    } else if (!state.listening && voiceActiveRef.current) {
      voiceActiveRef.current = false;
      setVoiceInterim(false);
      if (state.message) {
        searchRef.current = searchBeforeVoiceRef.current;
        setSearch(searchBeforeVoiceRef.current);
      }
    }
  }, []);

  const loadPage = useCallback(async (targetPage: number, append: boolean) => {
    const requestId = ++requestSequence.current;
    if (append) setLoadingMore(true);
    else setLoading(true);
    setError("");
    try {
      const result = await fetchStorePage({
        page: targetPage,
        limit: pageSize,
        q: debouncedSearch || undefined,
        category: selectedCategory || undefined,
      });
      if (!result) throw new Error("The store list is unavailable. Check your connection and try again.");
      if (requestId !== requestSequence.current) return;
      setStores((current) => append ? [...current, ...result.stores] : result.stores);
      setCategories(result.categories);
      setPage(result.page);
      setHasMore(result.hasMore);
      setIsApproximate(result.isApproximate);
    } catch (cause) {
      if (requestId === requestSequence.current) setError(cause instanceof Error ? cause.message : "Could not load stores. Try again.");
    } finally {
      if (requestId === requestSequence.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }, [debouncedSearch, selectedCategory]);

  useFocusEffect(useCallback(() => {
    void loadPage(1, false);
    return () => { requestSequence.current += 1; };
  }, [loadPage]));

  const loadMore = () => {
    if (!loading && !loadingMore && hasMore) void loadPage(page + 1, true);
  };

  const contentWidth = Math.min(width, spacing.storeListMaxWidth) - spacing.storePageInset * 2;
  const cardWidth = Math.max(0, (contentWidth - spacing.storeListGap) / 2);

  return <SafeAreaView edges={["top"]} style={styles.screen}>
    <StatusBar style="light" />
    <RefreshableScrollView
      contentContainerStyle={styles.page}
      keyboardShouldPersistTaps="handled"
      refreshAction={() => loadPage(1, false)}
      showsVerticalScrollIndicator={false}
    >
      <View style={[styles.content, { width: contentWidth }]}>
        <CustomerBrandHeader />
        <View style={styles.heading}>
          <Text style={styles.title}>Stores</Text>
          <Text style={styles.subtitle}>Find an open store and browse what’s in stock.</Text>
        </View>

        <View style={styles.searchBox}>
          <Icon color={darkColors.mutedText} name="search" size={spacing.lg} />
          <TextInput
            accessibilityLabel="Search stores by name"
            autoCapitalize="none"
            onChangeText={onSearchChange}
            placeholder="Search store names"
            placeholderTextColor={darkColors.placeholder}
            returnKeyType="search"
            style={styles.searchInput}
            value={search}
          />
          {search ? <Pressable accessibilityLabel="Clear search" accessibilityRole="button" onPress={() => onSearchChange("")} style={styles.clearSearch}>
            <Icon color={darkColors.mutedText} name="close" size={spacing.md} />
          </Pressable> : null}
          <VoiceSearchButton onFinalResult={onFinalVoiceResult} onInterimResult={onInterimVoiceResult} onStateChange={onVoiceStateChange} />
        </View>
        {voiceState.listening ? <Text accessibilityLiveRegion="polite" style={styles.voiceListening}>Listening...</Text> : null}
        {voiceState.message ? <View style={styles.voiceMessageRow}>
          <Text accessibilityLiveRegion="polite" accessibilityRole="alert" style={styles.voiceMessage}>{voiceState.message}</Text>
          {voiceState.canOpenSettings ? <Pressable accessibilityRole="button" onPress={() => void openVoiceSearchSettings()} style={styles.settingsButton}><Text style={styles.settingsText}>Open settings</Text></Pressable> : null}
        </View> : null}

        {categories.length ? <ScrollView contentContainerStyle={styles.categoryRow} horizontal showsHorizontalScrollIndicator={false}>
          {["", ...categories].map((category) => <Pressable accessibilityRole="button" accessibilityState={{ selected: selectedCategory === category }} key={category || "all-categories"} onPress={() => setSelectedCategory(category)}>
            <StatusChip label={category || "All stores"} tone={selectedCategory === category ? "success" : "neutral"} />
          </Pressable>)}
        </ScrollView> : null}

        {isApproximate ? <Text style={styles.approximateHint}>No exact match. Showing similar stores.</Text> : null}

        {error ? <SectionCard style={styles.errorCard}>
          <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text>
          <Button title="Retry" onPress={() => void loadPage(1, false)} />
        </SectionCard> : null}

        {loading && !stores.length ? <View style={styles.storeGrid}>
          {[0, 1, 2, 3].map((key) => <StoreSkeleton key={key} width={cardWidth} />)}
        </View> : null}

        {!loading && !error && !stores.length ? <EmptyState icon="store" title="No stores match your search" description={search || selectedCategory ? "Try another name or category." : "There are no open stores with available products right now."} /> : null}

        {stores.length ? <View style={styles.storeGrid}>
          {stores.map((store) => <StoreCard
            key={store.id}
            onPress={() => router.push({ pathname: "/(customer)/store/[storeId]", params: { storeId: store.id } })}
            store={store}
            style={{ width: cardWidth }}
          />)}
        </View> : null}

        {loading && stores.length ? <View style={styles.loadingHint}><Text style={styles.hintText}>Updating stores…</Text></View> : null}
        {hasMore && !error ? <View style={styles.loadMore}>
          <Button title="Load more stores" onPress={loadMore} loading={loadingMore} />
        </View> : null}
        {error && stores.length && hasMore ? <View style={styles.loadMore}>
          <Button title="Retry loading more" onPress={loadMore} loading={loadingMore} />
        </View> : null}
      </View>
    </RefreshableScrollView>
  </SafeAreaView>;
}

function StoreSkeleton({ width }: { width: number }) {
  return <View accessibilityLabel="Loading store" style={[styles.skeletonCard, { width }]}>
    <View style={styles.skeletonBanner} />
    <View style={styles.skeletonIdentity}>
      <View style={styles.skeletonLogo} />
      <View style={styles.skeletonCopy}>
        <View style={styles.skeletonName} />
        <View style={styles.skeletonCategory} />
      </View>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: darkColors.background },
  page: { alignItems: "center", paddingHorizontal: spacing.storePageInset, paddingBottom: spacing.xl },
  content: { maxWidth: spacing.storeListMaxWidth, alignSelf: "center", gap: spacing.md },
  heading: { gap: spacing.xxs },
  title: { ...typography.homeSection, color: darkColors.white },
  subtitle: { ...typography.homeBody, color: darkColors.mutedText },
  searchBox: { minHeight: spacing.homeSearchHeight, flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radius.search, backgroundColor: darkColors.inputSurface },
  searchInput: { flex: 1, minWidth: 0, ...typography.input, color: darkColors.white, paddingVertical: 0 },
  clearSearch: { padding: spacing.xxs },
  voiceListening: { ...typography.homeCaption, color: darkColors.primary },
  voiceMessageRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  voiceMessage: { flex: 1, ...typography.homeCaption, color: darkColors.error },
  settingsButton: { minHeight: spacing.xl, justifyContent: "center", paddingHorizontal: spacing.sm, borderRadius: radius.button, backgroundColor: darkColors.primaryTint },
  settingsText: { ...typography.homeCaption, color: darkColors.primary },
  categoryRow: { gap: spacing.xs, paddingVertical: spacing.xxs },
  approximateHint: { ...typography.homeCaption, color: darkColors.mutedText },
  errorCard: { borderColor: darkColors.error },
  errorText: { ...typography.homeCaption, color: darkColors.error },
  storeGrid: { flexDirection: "row", flexWrap: "wrap", columnGap: spacing.storeListGap, rowGap: spacing.md },
  loadingHint: { alignItems: "center", paddingVertical: spacing.xs },
  hintText: { ...typography.homeCaption, color: darkColors.mutedText },
  loadMore: { paddingTop: spacing.xs },
  skeletonCard: { overflow: "hidden", paddingBottom: spacing.xs, borderRadius: radius.card, backgroundColor: darkColors.storeSurface },
  skeletonBanner: { width: "100%", aspectRatio: spacing.homeStoreImageAspectRatio, backgroundColor: darkColors.border },
  skeletonIdentity: { flexDirection: "row", alignItems: "flex-end", gap: spacing.xs, marginTop: -spacing.storeCardLogoOverlap, paddingHorizontal: spacing.xs },
  skeletonLogo: { width: spacing.storeCardLogoSize, height: spacing.storeCardLogoSize, borderWidth: spacing.profileBorderWidth, borderColor: darkColors.white, borderRadius: radius.md, backgroundColor: darkColors.border },
  skeletonCopy: { flex: 1, gap: spacing.xxs, paddingBottom: spacing.xxs },
  skeletonName: { width: "82%", height: spacing.sm, borderRadius: radius.progress, backgroundColor: darkColors.border },
  skeletonCategory: { width: "58%", height: spacing.xs, borderRadius: radius.progress, backgroundColor: darkColors.border },
});
