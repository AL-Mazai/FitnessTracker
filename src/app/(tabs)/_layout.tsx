import { Tabs } from "expo-router";
import { ChartNoAxesCombined, ClipboardList, House } from "lucide-react-native";
import type { LucideIcon } from "lucide-react-native";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors } from "../../theme/colors";

function TabIcon({ Icon, focused }: { Icon: LucideIcon; focused: boolean }) {
  return (
    <View
      accessible={false}
      className={focused ? "items-center justify-center rounded-full bg-primarySoft" : "items-center justify-center"}
      style={{ width: 48, height: 29 }}
    >
      <Icon color={focused ? colors.primary : colors.muted} size={20} strokeWidth={focused ? 2.3 : 1.8} />
    </View>
  );
}

export default function TabLayout() {
  const { bottom } = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.background },
        tabBarLabelPosition: "below-icon",
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          elevation: 0,
          shadowOpacity: 0,
          height: 60 + bottom,
          paddingTop: 4,
          paddingBottom: 5 + bottom,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: "首页", tabBarIcon: (props) => <TabIcon {...props} Icon={House} /> }}
      />
      <Tabs.Screen
        name="record"
        options={{ title: "记录", tabBarIcon: (props) => <TabIcon {...props} Icon={ClipboardList} /> }}
      />
      <Tabs.Screen
        name="statistics"
        options={{ title: "统计", tabBarIcon: (props) => <TabIcon {...props} Icon={ChartNoAxesCombined} /> }}
      />
    </Tabs>
  );
}
