import { Tabs } from "expo-router";
import { type Ref } from "react";
import { Pressable, StyleSheet, type View } from "react-native";
import { Icon, type IconName } from "../../../components/ui/Icon";
import { useSupermarketStore } from "../../../features/supermarket/store";
import { darkColors, radius, spacing, typography } from "../../../theme";

function TabIcon({ name, focused }: { name: IconName; focused: boolean }) {
  return <Icon color={focused ? darkColors.primary : darkColors.tabInactive} name={name} size={spacing.tabIconSize} />;
}

export default function SupermarketTabsLayout() {
  const unreadOrderCount = useSupermarketStore((state) => state.unreadOrderCount);
  return <Tabs screenOptions={{
    headerShown: false,
    tabBarActiveTintColor: darkColors.primary,
    tabBarInactiveTintColor: darkColors.tabInactive,
    tabBarStyle: styles.tabBar,
    tabBarButton: ({ ref, ...props }) => <Pressable {...props} ref={ref as unknown as Ref<View>} android_ripple={{ color: "transparent" }} />,
    tabBarLabelStyle: styles.label,
    sceneStyle: styles.scene,
  }}>
    <Tabs.Screen name="index" options={{ title: "Dashboard", tabBarIcon: ({ focused }) => <TabIcon focused={focused} name="home" /> }} />
    <Tabs.Screen name="orders" options={{ title: "Orders", tabBarBadge: unreadOrderCount > 0 ? unreadOrderCount > 99 ? "99+" : unreadOrderCount : undefined, tabBarBadgeStyle: styles.badge, tabBarIcon: ({ focused }) => <TabIcon focused={focused} name="orders" /> }} />
    <Tabs.Screen name="products" options={{ title: "Products", tabBarIcon: ({ focused }) => <TabIcon focused={focused} name="store" /> }} />
    <Tabs.Screen name="more" options={{ title: "More", tabBarIcon: ({ focused }) => <TabIcon focused={focused} name="grid" /> }} />
  </Tabs>;
}

const styles = StyleSheet.create({
  scene: { backgroundColor: darkColors.background },
  tabBar: { height: spacing.tabBarHeight, paddingTop: spacing.sm, backgroundColor: darkColors.tabBar, borderTopWidth: 0, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  label: { ...typography.tabLabel },
  badge: { backgroundColor: darkColors.primary, color: darkColors.white, fontFamily: typography.tabLabel.fontFamily },
});
