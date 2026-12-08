import { ChevronDown, ChevronRight, ChevronUp, Dumbbell, Moon, Plus, Sun, Sunrise } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { compactFoodName, formatAmount, mealLabels } from '../../domain/nutrition';
import type { MealRecord, MealType, RegularMealType } from '../../domain/nutrition';
import { calculateEnergyBalance, workoutSessionLabel, workoutTimeFields } from '../../domain/workout';
import type { DailyWorkouts } from '../../domain/workout';
import { colors } from '../../theme/colors';
import { HomePanel } from './home-panel';

const meals = [
  { key: 'breakfast', Icon: Sunrise, tint: '#FBF0D9', ink: '#875C1B' },
  { key: 'lunch', Icon: Sun, tint: '#FBE7D9', ink: '#934B28' },
  { key: 'dinner', Icon: Moon, tint: '#EAE6F9', ink: '#5F4E92' },
] as const;

export function MealCard({ records, onMealPress }: {
  records: MealRecord[];
  onMealPress: (meal: MealType, recordId?: string) => void;
}) {
  const [expandedMeals, setExpandedMeals] = useState<Partial<Record<RegularMealType, boolean>>>({});

  return (
    <HomePanel>
      {meals.map(({ key, Icon, tint, ink }, index) => {
        const label = mealLabels[key];
        const items = records.filter((record) => record.mealType === key);
        const expanded = Boolean(expandedMeals[key]);
        const Chevron = expanded ? ChevronUp : ChevronDown;
        const totalKcal = items.reduce((total, record) => total + record.nutrition.kcal, 0);
        const summary = items.length === 0 ? '暂无食物' : `${items.length} 项食物 · ${formatAmount(totalKcal)} kcal`;
        const mealSummary = (
          <>
            <View style={[styles.mealIcon, { backgroundColor: tint }]}>
              <Icon color={ink} size={18} strokeWidth={1.8} />
            </View>
            <View style={styles.mealCopy}>
              <Text style={styles.mealTitle}>{label}</Text>
              <Text style={styles.muted}>{summary}</Text>
            </View>
          </>
        );

        return (
          <View key={key} style={[styles.mealGroup, index !== 0 && styles.separator]}>
            <View style={styles.mealHeader}>
              {items.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${label}，${summary}`}
                  aria-expanded={expanded}
                  onPress={() => setExpandedMeals((previous) => ({ ...previous, [key]: !previous[key] }))}
                  style={({ pressed }) => [styles.mealLine, pressed && styles.pressed]}
                >
                  {mealSummary}
                  <Chevron color={colors.muted} size={17} />
                </Pressable>
              ) : (
                <View style={styles.mealLine}>{mealSummary}</View>
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`添加${label}食物`}
                onPress={() => onMealPress(key)}
                style={({ pressed }) => [styles.mealAddAction, pressed && styles.pressed]}
              >
                <View style={styles.mealAdd}>
                  <Plus color={colors.primary} size={19} strokeWidth={1.7} />
                </View>
              </Pressable>
            </View>
            {expanded && items.length > 0 && (
              <View style={styles.mealFoods}>
                {items.map((record, itemIndex) => {
                  const name = compactFoodName(record.foodName);
                  const weight = `${formatAmount(record.portionG)} g`;
                  const energy = `${formatAmount(record.nutrition.kcal)} kcal`;
                  return (
                    <Pressable
                      key={record.id}
                      accessibilityRole="button"
                      accessibilityLabel={`查看${label}：${name}，${weight}，${energy}`}
                      onPress={() => onMealPress(key, record.id)}
                      android_ripple={{ color: colors.primarySoft }}
                    >
                      <View style={[styles.foodLine, itemIndex !== 0 && styles.separator]}>
                        <View style={styles.mealCopy}>
                          <Text style={styles.foodName}>{name}</Text>
                          <Text style={styles.muted}>{weight}</Text>
                        </View>
                        <Text style={styles.foodEnergy}>{energy}</Text>
                        <View style={styles.foodArrow}><ChevronRight size={15} color={colors.muted} /></View>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>
        );
      })}
    </HomePanel>
  );
}

export function WorkoutCard({ data, onWorkoutPress }: { data: DailyWorkouts; onWorkoutPress: (id?: string) => void }) {
  const trainingMetrics = [
    { label: '训练次数', amount: String(data.sessions.length), unit: '次' },
    { label: '训练时长', amount: formatAmount(data.durationS / 60), unit: '分钟' },
    { label: '估算消耗', amount: data.grossKcal === null ? '待补体重' : String(Math.round(data.grossKcal)), unit: data.grossKcal === null ? '' : 'kcal' },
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
        {data.sessions.map((session) => {
          const label = workoutSessionLabel(session);
          const time = session.estimate.version === 1 ? workoutTimeFields(session).start : `${formatAmount(session.durationS / 60)} 分钟`;
          const movements = session.exercises.map(({ name }) => name).join('、');
          return (
            <Pressable key={session.id} accessibilityRole="button"
              accessibilityLabel={`查看${label}，${time}，${movements}`}
              onPress={() => onWorkoutPress(session.id)} style={styles.workoutAction}>
              <Dumbbell color={colors.primary} size={19} strokeWidth={1.7} />
              <View className="flex-1">
                <Text className="font-medium text-text">{session.planName ?? movements}</Text>
                <Text style={styles.muted}>{time} · {session.planName ? `${session.exercises.length} 个动作` : label}</Text>
              </View>
              <Text style={styles.actionLabel}>详情</Text>
            </Pressable>
          );
        })}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="添加训练"
          onPress={() => onWorkoutPress()}
          style={({ pressed }) => [styles.workoutAction, pressed && styles.pressed]}
        >
          <Dumbbell color={colors.primary} size={19} strokeWidth={1.7} />
          <Text style={[styles.muted, styles.workoutSummary]}>{data.sessions.length ? '记录另一场训练' : '暂无训练动作'}</Text>
          <Text style={styles.actionLabel}>添加训练</Text>
        </Pressable>
      </View>
    </HomePanel>
  );
}

export function EnergyBalanceCard({ kcal, hasMeals, workouts }: { kcal: number | null; hasMeals: boolean; workouts: DailyWorkouts | null }) {
  const { totalKcal, balanceKcal } = workouts ? calculateEnergyBalance(hasMeals ? kcal : null, workouts) : { totalKcal: null, balanceKcal: null };
  const estimate = (value: number) => `约 ${Math.round(value)} kcal`;
  const balanceMetrics = [
    { label: '饮食摄入', amount: kcal === null ? '—' : hasMeals ? `${formatAmount(kcal)} kcal` : '暂无饮食' },
    { label: '估算日常活动基线', amount: workouts?.baselineKcal == null ? '待估算' : estimate(workouts.baselineKcal) },
    { label: '估算运动净消耗', amount: workouts?.netKcal == null ? '待估算' : estimate(workouts.netKcal) },
    { label: '估算全天总消耗', amount: totalKcal === null ? '待估算' : estimate(totalKcal) },
    { label: '估算热量差', amount: balanceKcal === null ? (kcal !== null && !hasMeals ? '暂无饮食' : '待估算')
      : Math.round(Math.abs(balanceKcal)) === 0 ? '约 0 kcal' : `${balanceKcal > 0 ? '盈余' : '缺口'} ${estimate(Math.abs(balanceKcal))}` },
  ];
  return (
    <HomePanel>
      {balanceMetrics.map(({ label, amount }, index) => (
        <View key={label} style={[styles.energyLine, index !== 0 && styles.separator]}>
          <Text style={styles.energyLabel}>{label}</Text>
          <Text style={styles.energyAmount}>{amount}</Text>
        </View>
      ))}
      <Text style={styles.balanceNote}>{totalKcal === null ? '全天估算需要可用的日常活动基线和当日各次训练的估算。' : '日常活动基线包含基础代谢，运动净消耗已扣除训练时段的静息消耗。'}</Text>
    </HomePanel>
  );
}

const styles = StyleSheet.create({
  mealGroup: { paddingVertical: 5, gap: 5 },
  mealHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  mealLine: {
    flex: 1,
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  mealIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  mealCopy: { flex: 1, minWidth: 0, gap: 2 },
  mealAddAction: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  mealAdd: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primarySoft },
  mealTitle: { color: colors.text, fontSize: 15, fontWeight: '600' },
  mealFoods: { backgroundColor: colors.background, borderRadius: 12, overflow: 'hidden' },
  foodLine: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  foodName: { color: colors.text, fontSize: 14, fontWeight: '600' },
  foodEnergy: { maxWidth: '38%', textAlign: 'right', color: colors.text, fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  foodArrow: { width: 15, alignItems: 'center', flexShrink: 0 },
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
