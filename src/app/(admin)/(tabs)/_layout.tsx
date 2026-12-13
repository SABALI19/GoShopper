import { Tabs } from "expo-router";
import { type Ref } from "react";
import { Pressable, StyleSheet, type View } from "react-native";
import { Icon, type IconName } from "../../../components/ui/Icon";
import { darkColors, radius, spacing, typography } from "../../../theme";

function TabIcon({ name, focused }: { name: IconName; focused: boolean }) { return <Icon name={name} size={spacing.tabIconSize} color={focused ? darkColors.primary : darkColors.tabInactive} />; }

export default function AdminTabsLayout() {
  return <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: darkColors.primary, tabBarInactiveTintColor: darkColors.tabInactive, tabBarStyle: styles.bar, tabBarButton: ({ ref, ...props }) => <Pressable {...props} ref={ref as unknown as Ref<View>} android_ripple={{ color: "transparent" }} />, tabBarLabelStyle: styles.label, sceneStyle: styles.scene }}>
    <Tabs.Screen name="index" options={{ title: "Overview", tabBarIcon: ({ focused }) => <TabIcon name="home" focused={focused} /> }} />
    <Tabs.Screen name="applications" options={{ title: "Applications", tabBarIcon: ({ focused }) => <TabIcon name="orders" focused={focused} /> }} />
    <Tabs.Screen name="stores" options={{ title: "Stores", tabBarIcon: ({ focused }) => <TabIcon name="store" focused={focused} /> }} />
    <Tabs.Screen name="orders" options={{ title: "Orders", tabBarIcon: ({ focused }) => <TabIcon name="orders" focused={focused} /> }} />
    <Tabs.Screen name="more" options={{ title: "More", tabBarIcon: ({ focused }) => <TabIcon name="grid" focused={focused} /> }} />
  </Tabs>;
}

const styles = StyleSheet.create({ scene: { backgroundColor: darkColors.background }, bar: { height: spacing.tabBarHeight, paddingTop: spacing.xs, backgroundColor: darkColors.tabBar, borderTopWidth: 0, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg }, label: { ...typography.tabLabel } });
