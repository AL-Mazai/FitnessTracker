import { Pencil } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';

import { formatAmount } from '../../domain/nutrition';
import { bodyMetrics } from '../../domain/body';
import { ageOnDate } from '../../domain/workout';
import { colors } from '../../theme/colors';
import { WorkoutAction, WorkoutError, WorkoutLoading } from '../workouts/workout-controls';
import { useWorkoutProfile } from '../workouts/use-workout-profile';
import { HomePanel } from './home-panel';

export function ProfileCard({ today, onEdit }: { today: string; onEdit: () => void }) {
  const { data, error, reload } = useWorkoutProfile(today);
  const age = ageOnDate(data?.birthDate ?? null, today);
  const measurements = data ? bodyMetrics.map(({ label, value, unit }) => ({
    label, value: data[value] === null ? '—' : `${formatAmount(data[value])} ${unit}`,
  })) : [];

  return (
    <HomePanel>
      <View className="gap-2">
        <View className="flex-row items-center justify-between gap-2">
          <Text accessibilityRole="header" className="text-lg font-bold text-text">身体资料</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="编辑身体资料" onPress={onEdit}
            className="min-h-[44px] flex-row items-center gap-1.5 rounded-control bg-primarySoft px-3">
            <Pencil size={15} color={colors.primary} />
            <Text className="text-sm font-semibold text-primary">编辑</Text>
          </Pressable>
        </View>
        {data ? (
          <View className="gap-2">
            <ProfileMetrics items={[
              { label: '性别', value: data.bmrSex === 'male' ? '男' : data.bmrSex === 'female' ? '女' : '—' },
              { label: '年龄', value: age === null ? '—' : `${age} 岁` },
              { label: '身高', value: data.heightCm === null ? '—' : `${formatAmount(data.heightCm)} cm` },
              measurements[0],
            ]} />
            <ProfileMetrics items={measurements.slice(1)} />
          </View>
        ) : error ? (
          <><WorkoutError message={error} /><WorkoutAction label="重新读取资料" tone="secondary" onPress={reload} /></>
        ) : <WorkoutLoading label="正在读取资料…" />}
      </View>
    </HomePanel>
  );
}

function ProfileMetrics({ items }: { items: { label: string; value: string }[] }) {
  return (
    <View className="flex-row flex-wrap gap-2">
      {items.map(({ label, value }) => (
        <View key={label} className="min-w-[54px] flex-1 gap-1 rounded-control bg-background p-2">
          <Text className="text-xs text-muted">{label}</Text>
          <Text className="text-sm font-bold tabular-nums text-text">{value}</Text>
        </View>
      ))}
    </View>
  );
}
