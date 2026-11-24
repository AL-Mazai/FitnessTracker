import { router, useLocalSearchParams } from "expo-router";
import { Dumbbell, Utensils } from "lucide-react-native";
import { View } from "react-native";

import { FeatureOption } from "../../components/feature-option";
import { FeatureScreen } from "../../components/feature-screen";
import { parseLocalDateKey } from "../../domain/local-date";
import { isMealType } from "../../domain/nutrition";
import { HomeDateControl, useHomeDay } from "../home/home-date-control";
import { MealRecords } from "../meals/meal-records";
import { WorkoutRecords } from "../workouts/workout-records";

const entries = {
  meal: { label: "饮食", description: "浏览餐次和添加食物", icon: Utensils },
  workout: { label: "训练", description: "记录动作、组次和训练时长", icon: Dumbbell },
} as const;

export default function RecordScreen() {
  const { date: dateParam, entry, meal, recordId, openAdd, request } = useLocalSearchParams();
  const homeDate = useHomeDay();
  const { today } = homeDate;
  const day = typeof dateParam === "string" && dateParam <= today && parseLocalDateKey(dateParam)
    ? dateParam
    : homeDate.day;
  const selected = entry === "workout" ? "workout" : "meal";
  function setDay(date: string | null) {
    router.setParams({ date: date ?? today, openAdd: '0', recordId: '', request: '' });
  }

  return (
    <FeatureScreen title="记录">
      <HomeDateControl day={day} today={today} selectDay={setDay} />
      <View accessibilityRole="tablist" className="flex-row gap-2 rounded-card border border-border bg-surface p-2">
        {Object.entries(entries).map(([key, item]) => (
          <FeatureOption
            key={key}
            title={item.label}
            description={item.description}
            icon={item.icon}
            selected={key === selected}
            onPress={() => router.setParams({ entry: key, openAdd: '0', recordId: '', request: '' })}
          />
        ))}
      </View>
      {selected === "meal" ? (
        <MealRecords
          day={day}
          initialMeal={isMealType(meal) ? meal : undefined}
          recordId={typeof recordId === 'string' && recordId ? recordId : undefined}
          openAdd={openAdd === '1'}
          request={typeof request === 'string' && request ? request : undefined}
        />
      ) : (
        <WorkoutRecords
          day={day}
          recordId={typeof recordId === 'string' && recordId ? recordId : undefined}
          openAdd={openAdd === '1'}
          request={typeof request === 'string' ? request : undefined}
          onDayChange={setDay}
          onProfile={() => router.push('/profile')}
        />
      )}
    </FeatureScreen>
  );
}
