import { useState } from "react";
import { Activity, Scale, Utensils } from "lucide-react-native";
import { View } from "react-native";

import { FeatureEmpty } from "../../components/feature-empty";
import { FeatureOption } from "../../components/feature-option";
import { FeatureScreen } from "../../components/feature-screen";

const categories = [
  { key: "meal", label: "饮食", empty: "记录的热量和营养摄入将在这里显示趋势。", icon: Utensils },
  { key: "workout", label: "训练", empty: "训练次数、运动消耗和训练部位将在这里汇总。", icon: Activity },
  { key: "weight", label: "体重", empty: "体重曲线和历史记录将在这里显示。", icon: Scale },
] as const;

type Category = (typeof categories)[number];

export default function StatisticsScreen() {
  const [selected, setSelected] = useState<Category>(categories[0]);

  return (
    <FeatureScreen title="统计" description="查看饮食、训练和体重的长期趋势。">
      <View accessibilityRole="tablist" className="flex-row gap-1 rounded-card border border-border bg-surface p-2">
        {categories.map((category) => (
          <FeatureOption
            key={category.key}
            title={category.label}
            description={category.empty}
            icon={category.icon}
            selected={category.key === selected.key}
            onPress={() => setSelected(category)}
          />
        ))}
      </View>
      <FeatureEmpty title={`暂无${selected.label}数据`} description={selected.empty} icon={selected.icon} />
    </FeatureScreen>
  );
}
