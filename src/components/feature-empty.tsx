import type { LucideIcon } from "lucide-react-native";
import { Text, View } from "react-native";

import { colors } from "../theme/colors";

type FeatureEmptyProps = {
  title: string;
  description: string;
  icon: LucideIcon;
};

export function FeatureEmpty({ title, description, icon: Icon }: FeatureEmptyProps) {
  return (
    <View className="items-center gap-3 rounded-card border border-border bg-surface px-6 py-10">
      <View className="h-12 w-12 items-center justify-center rounded-control bg-primarySoft">
        <Icon size={22} color={colors.primary} strokeWidth={1.8} />
      </View>
      <Text accessibilityRole="header" className="mt-1 text-center text-lg font-bold text-text">
        {title}
      </Text>
      <Text className="max-w-[280px] text-center text-sm leading-6 text-muted">{description}</Text>
    </View>
  );
}
