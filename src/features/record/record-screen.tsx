import { router, useLocalSearchParams } from "expo-router";
import { Dumbbell, Utensils } from "lucide-react-native";
import { View } from "react-native";

import { FeatureEmpty } from "../../components/feature-empty";
import { FeatureOption } from "../../components/feature-option";
import { FeatureScreen } from "../../components/feature-screen";
import { formatLocalDateLabel, parseLocalDateKey, toLocalDateKey } from "../../domain/local-date";

const mealLabels = new Map([
  ["breakfast", "早餐"],
  ["lunch", "午餐"],
  ["dinner", "晚餐"],
  ["snack", "加餐"],
]);

const entries = {
  meal: { label: "饮食", empty: "饮食记录将在食物库接入后开放。", icon: Utensils },
  workout: { label: "训练", empty: "训练记录将在动作库接入后开放。", icon: Dumbbell },
} as const;

export default function RecordScreen() {
  const { date: dateParam, entry, meal } = useLocalSearchParams();
  const today = new Date();
  const date = typeof dateParam === "string" && dateParam <= toLocalDateKey(today)
    ? parseLocalDateKey(dateParam) ?? today
    : today;
  const selected = entry === "workout" ? "workout" : "meal";
  const content = entries[selected];
  const mealLabel = selected === "meal" && typeof meal === "string" ? mealLabels.get(meal) : undefined;

  return (
    <FeatureScreen title="记录" description={[formatLocalDateLabel(date), mealLabel].filter(Boolean).join(" · ")}>
      <View accessibilityRole="tablist" className="flex-row gap-2 rounded-card border border-border bg-surface p-2">
        {Object.entries(entries).map(([key, item]) => (
          <FeatureOption
            key={key}
            title={item.label}
            description={item.empty}
            icon={item.icon}
            selected={key === selected}
            onPress={() => router.setParams({ entry: key, meal: undefined })}
          />
        ))}
      </View>
      <FeatureEmpty title={`暂无${mealLabel ?? content.label}记录`} description={content.empty} icon={content.icon} />
    </FeatureScreen>
  );
}
