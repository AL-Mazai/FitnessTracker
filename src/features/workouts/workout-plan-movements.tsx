import { Text, View } from 'react-native';

import { formatAmount } from '../../domain/nutrition';
import type { WorkoutExercise } from '../../domain/workout';

export function WorkoutPlanMovements({ exercises }: { exercises: WorkoutExercise[] }) {
  return (
    <View className="gap-1">
      {exercises.map(({ name, sets }, index) => {
        const [first] = sets;
        const uniform = first && sets.every(({ weightKg, reps }) => weightKg === first.weightKg && reps === first.reps);
        return (
          <View key={index} className="gap-0.5 rounded-control bg-background px-3 py-2">
            <Text className="text-sm font-semibold text-text">{name}</Text>
            {first && <Text className="text-xs leading-5 text-muted">
              {uniform
                ? `${sets.length} 组 · 每组 ${first.reps} 次 · ${first.weightKg === 0 ? '自重' : `${formatAmount(first.weightKg)} kg`}`
                : sets.map(({ weightKg, reps }) => `${formatAmount(weightKg)} kg × ${reps} 次`).join(' / ')}
            </Text>}
          </View>
        );
      })}
    </View>
  );
}
