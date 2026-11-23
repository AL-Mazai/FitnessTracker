import type { LucideIcon } from "lucide-react-native";
import { Pressable, Text, View } from "react-native";

import { colors } from "../theme/colors";

type FeatureOptionProps = {
  title: string;
  description: string;
  icon: LucideIcon;
  selected: boolean;
  onPress: () => void;
};

export function FeatureOption({ title, description, icon: Icon, selected, onPress }: FeatureOptionProps) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={title}
      accessibilityHint={description}
      accessibilityState={{ selected }}
      onPress={onPress}
      className={selected
        ? "min-h-[48px] flex-1 items-center justify-center rounded-control bg-primarySoft px-2 py-3"
        : "min-h-[48px] flex-1 items-center justify-center rounded-control bg-surface px-2 py-3"}
    >
      <View className="flex-row flex-wrap items-center justify-center gap-1.5">
        <Icon size={17} color={selected ? colors.primary : colors.muted} />
        <Text className={selected ? "text-center text-sm font-semibold text-primary" : "text-center text-sm font-medium text-muted"}>
          {title}
        </Text>
      </View>
    </Pressable>
  );
}
