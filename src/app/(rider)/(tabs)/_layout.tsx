import { Tabs } from "expo-router";
import { useAuth } from "@/features/auth/AuthProvider";
import { type Ref } from "react";
import { Pressable, StyleSheet, type View } from "react-native";
import { Icon, type IconName } from "../../../components/ui/Icon";
import { darkColors, radius, spacing, typography } from "../../../theme";
import { useRiderDispatchPresence } from "../../../features/rider/useRiderDispatchPresence";

function TabIcon({ name, focused }: { name: IconName; focused: boolean }) { return <Icon name={name} size={spacing.tabIconSize} color={focused ? darkColors.primary : darkColors.tabInactive} />; }
export default function RiderTabs() { const { getToken } = useAuth(); useRiderDispatchPresence(getToken); return <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: darkColors.primary, tabBarInactiveTintColor: darkColors.tabInactive, tabBarStyle: styles.bar, tabBarButton: ({ ref, ...props }) => <Pressable {...props} ref={ref as unknown as Ref<View>} android_ripple={{ color: "transparent" }} />, tabBarLabelStyle: styles.label, sceneStyle: styles.scene }}>
  <Tabs.Screen name="index" options={{ title: "Dashboard", tabBarIcon: ({ focused }) => <TabIcon name="home" focused={focused} /> }} />
  <Tabs.Screen name="deliveries" options={{ title: "Deliveries", tabBarIcon: ({ focused }) => <TabIcon name="orders" focused={focused} /> }} />
  <Tabs.Screen name="earnings" options={{ title: "Earnings", tabBarIcon: ({ focused }) => <TabIcon name="cash" focused={focused} /> }} />
  <Tabs.Screen name="profile" options={{ title: "Profile", tabBarIcon: ({ focused }) => <TabIcon name="profile" focused={focused} /> }} />
</Tabs>; }
const styles = StyleSheet.create({ scene: { backgroundColor: darkColors.background }, bar: { height: spacing.tabBarHeight, paddingTop: spacing.sm, backgroundColor: darkColors.tabBar, borderTopWidth: 0, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg }, label: { ...typography.tabLabel } });
