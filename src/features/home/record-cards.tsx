import { Coffee, Dumbbell, Moon, Plus, Sun, Sunrise } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { formatAmount, mealLabels } from '../../domain/nutrition';
import type { MealRecord, MealType } from '../../domain/nutrition';
import type { DailyWorkouts } from '../../domain/workout';
import { colors } from '../../theme/colors';
import { HomePanel } from './home-panel';

const meals = [
  { key: 'breakfast', Icon: Sunrise, tint: '#FBF0D9', ink: '#875C1B' },
  { key: 'lunch', Icon: Sun, tint: '#FBE7D9', ink: '#934B28' },
  { key: 'dinner', Icon: Moon, tint: '#EAE6F9', ink: '#5F4E92' },
  { key: 'snack', Icon: Coffee, tint: '#E4F1E9', ink: '#34644D' },
] as const;

export function MealCard({ records, onMealPress }: {
  records: MealRecord[];
  onMealPress: (meal: MealType, recordId?: string) => void;
}) {
  return (
    <HomePanel>
      {meals.map(({ key, Icon, tint, ink }, index) => {
        const label = mealLabels[key];
        const items = records.filter((record) => record.mealType === key);
        return (
          <View key={key} style={index !== 0 ? styles.separator : undefined}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`添加${label}食物`}
              onPress={() => onMealPress(key)}
              style={({ pressed }) => [styles.mealLine, pressed && styles.pressed]}
            >
              <View className="items-center justify-center" style={[styles.mealIcon, { backgroundColor: tint }]}>
                <Icon color={ink} size={18} strokeWidth={1.8} />
              </View>
              <View className="flex-1">
                <Text style={styles.mealTitle}>{label}</Text>
                <Text style={styles.muted}>{items.length === 0 ? '暂无食物' : `${items.length} 项食物`}</Text>
              </View>
              <Plus color={colors.primary} size={19} strokeWidth={1.7} />
            </Pressable>
            {items.map((record) => (
              <Pressable
                key={record.id}
                accessibilityRole="button"
                accessibilityLabel={`查看${label}：${record.foodName}，${formatAmount(record.portionG)} g，${formatAmount(record.nutrition.kcal)} kcal`}
                onPress={() => onMealPress(key, record.id)}
                style={({ pressed }) => [styles.foodLine, pressed && styles.pressed]}
              >
                <View className="flex-1">
                  <Text className="font-medium text-text">{record.foodName}</Text>
                  <Text style={styles.muted}>{formatAmount(record.portionG)} g</Text>
                </View>
                <Text style={styles.energyAmount}>{formatAmount(record.nutrition.kcal)} kcal</Text>
              </Pressable>
            ))}
          </View>
        );
      })}
    </HomePanel>
  );
}

export function WorkoutCard({ data, onWorkoutPress }: { data?: DailyWorkouts | null; onWorkoutPress: () => void }) {
  const trainingMetrics = [
    { label: '训练次数', amount: String(data?.sessions.length ?? 0), unit: '次' },
    { label: '训练时长', amount: String(Math.round((data?.durationS ?? 0) / 60)), unit: '分钟' },
    { label: '估算消耗', amount: data?.grossKcal === null ? '待完善' : formatAmount(data?.grossKcal ?? 0), unit: data?.grossKcal === null ? '' : 'kcal' },
  ];
  return (
    <HomePanel>
      <View className="gap-4">
        <View className="flex-row flex-wrap gap-2">
          {trainingMetrics.map(({ label, amount, unit }) => (
            <View key={label} style={styles.metric}>
              <Text style={styles.muted}>{label}</Text>
              <Text style={styles.metricAmount}>{amount} <Text style={styles.muted}>{unit}</Text></Text>
            </View>
          ))}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="暂无训练动作，前往训练记录"
          onPress={onWorkoutPress}
          style={({ pressed }) => [styles.workoutAction, pressed && styles.pressed]}
        >
          <Dumbbell color={colors.primary} size={19} strokeWidth={1.7} />
          <Text style={[styles.muted, styles.workoutSummary]}>{data?.sessions.length ? data.sessions.flatMap((s) => s.exercises.map((e) => e.name)).join('、') : '暂无训练动作'}</Text>
          <Text style={styles.actionLabel}>前往记录</Text>
        </Pressable>
      </View>
    </HomePanel>
  );
}

export function EnergyBalanceCard({ kcal, workouts }: { kcal: number | null; workouts?: DailyWorkouts | null }) {
  const balanceMetrics = [
    { label: '饮食摄入', amount: kcal === null ? '—' : `${formatAmount(kcal)} kcal` },
    { label: '估算运动消耗', amount: !workouts || workouts.grossKcal === null ? '待完善' : `${formatAmount(workouts.grossKcal)} kcal` },
    { label: '估算全天总消耗', amount: workouts?.baselineKcal !== null && workouts?.netKcal !== null && workouts ? `${formatAmount(workouts.baselineKcal + workouts.netKcal)} kcal` : '待完善' },
    { label: '热量盈余或缺口', amount: '待完善' },
  ];
  return (
    <HomePanel>
      {balanceMetrics.map(({ label, amount }, index) => (
        <View key={label} style={[styles.energyLine, index !== 0 && styles.separator]}>
          <Text style={styles.energyLabel}>{label}</Text>
          <Text style={styles.energyAmount}>{amount}</Text>
        </View>
      ))}
      <Text style={styles.balanceNote}>完善身体资料后可估算全天消耗及收支。</Text>
    </HomePanel>
  );
}

const styles = StyleSheet.create({
  mealLine: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 2,
    paddingVertical: 7,
  },
  mealIcon: { width: 38, height: 38, borderRadius: 12 },
  mealTitle: { color: colors.text, fontSize: 15, fontWeight: '600' },
  foodLine: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginLeft: 52,
    paddingVertical: 5,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  muted: { color: colors.muted, fontSize: 12 },
  separator: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  pressed: { opacity: 0.62 },
  metric: {
    flexBasis: 84,
    flexGrow: 1,
    borderRadius: 13,
    paddingHorizontal: 9,
    paddingVertical: 9,
    backgroundColor: colors.background,
  },
  metricAmount: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  workoutAction: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 },
  workoutSummary: { flex: 1 },
  actionLabel: { color: colors.primary, fontSize: 13, fontWeight: '700' },
  energyLine: {
    minHeight: 42,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
  },
  energyLabel: { color: colors.text, fontSize: 14, flexShrink: 1 },
  energyAmount: {
    color: colors.muted,
    fontSize: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  balanceNote: { marginTop: 8, color: colors.muted, fontSize: 12 },
});
