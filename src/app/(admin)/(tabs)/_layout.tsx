import { Tabs } from "expo-router";
import { type Ref } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "../../../components/ui/Icon";
import { darkColors, radius, spacing, typography } from "../../../theme";

function TabIcon({ name, focused }: { name: IconName; focused: boolean }) {
  return (
    <View style={[styles.iconPill, focused && styles.iconPillActive]}>
      <Icon name={name} size={spacing.tabIconSize} color={focused ? darkColors.primaryText : darkColors.mutedText} strokeWidth={focused ? 2.25 : 1.7} />
    </View>
  );
}

export default function AdminTabsLayout() {
  const insets = useSafeAreaInsets();
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: darkColors.primaryText,
      tabBarInactiveTintColor: darkColors.mutedText,
      tabBarStyle: [styles.bar, { height: spacing.tabBarHeight + insets.bottom, paddingBottom: Math.max(insets.bottom, spacing.xs) }],
      tabBarButton: ({ ref, ...props }) => (
        <Pressable
          {...props}
          ref={ref as unknown as Ref<View>}
          accessibilityRole="tab"
          accessibilityState={props.accessibilityState}
          style={[props.style, styles.tabButton]}
          android_ripple={{ color: "transparent" }}
        />
      ),
      tabBarItemStyle: styles.item,
      tabBarLabelStyle: styles.label,
      sceneStyle: styles.scene,
    }}>
      <Tabs.Screen name="index" options={{ title: "Overview", tabBarAccessibilityLabel: "Overview", tabBarIcon: ({ focused }) => <TabIcon name="grid" focused={focused} /> }} />
      <Tabs.Screen name="applications" options={{ title: "Applications", tabBarAccessibilityLabel: "Applications", tabBarIcon: ({ focused }) => <TabIcon name="application" focused={focused} /> }} />
      <Tabs.Screen name="stores" options={{ title: "Stores", tabBarAccessibilityLabel: "Stores", tabBarIcon: ({ focused }) => <TabIcon name="store" focused={focused} /> }} />
      <Tabs.Screen name="orders" options={{ title: "Orders", tabBarAccessibilityLabel: "Orders", tabBarIcon: ({ focused }) => <TabIcon name="receipt" focused={focused} /> }} />
      <Tabs.Screen name="more" options={{ title: "More", tabBarAccessibilityLabel: "More", tabBarIcon: ({ focused }) => <TabIcon name="more" focused={focused} /> }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  scene: { backgroundColor: darkColors.background },
  bar: { paddingTop: spacing.xs, backgroundColor: darkColors.surface, borderTopWidth: 1, borderTopColor: darkColors.border, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  item: { paddingTop: spacing.xxs },
  tabButton: { minHeight: spacing.tabIconActiveBox + spacing.sm, alignItems: "center", justifyContent: "center" },
  label: { ...typography.adminTabLabel, marginTop: spacing.xxs },
  iconPill: { width: spacing.tabIconActiveBox + spacing.sm, height: spacing.tabIconActiveBox - spacing.xs, alignItems: "center", justifyContent: "center", borderRadius: radius.round },
  iconPillActive: { backgroundColor: darkColors.primaryContainer },
});
