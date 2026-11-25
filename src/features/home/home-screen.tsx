import { useRouter } from 'expo-router';
import { Activity } from 'lucide-react-native';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IntakeStatus } from '../../components/intake-status';
import type { MealType } from '../../domain/nutrition';
import { colors } from '../../theme/colors';
import { useDailyIntake } from '../nutrition/use-daily-intake';
import { useDailyWorkouts } from '../workouts/use-daily-workouts';
import { WorkoutAction, WorkoutError, WorkoutLoading, WorkoutPanel } from '../workouts/workout-controls';
import { HomeDateControl, useHomeDay } from './home-date-control';
import { HomeSection } from './home-panel';
import { NutritionCard } from './nutrition-card';
import { ProfileCard } from './profile-card';
import { EnergyBalanceCard, MealCard, WorkoutCard } from './record-cards';

export default function HomeScreen() {
  const router = useRouter();
  const selectedDate = useHomeDay();
  const { day, today } = selectedDate;
  const intake = useDailyIntake(day);
  const workouts = useDailyWorkouts(day);

  function goToMeal(meal: MealType, recordId?: string) {
    router.navigate({
      pathname: '/record',
      params: {
        entry: 'meal',
        date: day,
        meal,
        recordId: recordId ?? '',
        openAdd: recordId ? '0' : '1',
        request: String(Date.now()),
      },
    });
  }

  function goToWorkout(recordId?: string) {
    router.navigate({
      pathname: '/record',
      params: { entry: 'workout', date: day, recordId: recordId ?? '', openAdd: recordId ? '0' : '1', request: String(Date.now()) },
    });
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View className="gap-3">
          <View className="flex-row items-center justify-between gap-3">
            <Text accessibilityRole="header" style={styles.heading}>
              {day === today ? '今日概览' : '历史概览'}
            </Text>
            <View className="items-center justify-center" style={styles.mark} accessible={false}>
              <Activity color={colors.primary} size={22} strokeWidth={1.8} />
            </View>
          </View>
          <HomeDateControl {...selectedDate} />
        </View>

        <ProfileCard today={today} onEdit={() => router.push('/profile')} />

        <HomeSection title="营养摄入">
          {intake.data ? (
            <NutritionCard
              intake={intake.data}
              onGoalsPress={() => router.push({ pathname: '/intake', params: { mode: 'goals' } })}
              onWaterPress={() => router.push({ pathname: '/intake', params: { mode: 'water', date: day } })}
            />
          ) : <IntakeStatus error={intake.error} onRetry={intake.reload} />}
        </HomeSection>
        <HomeSection title="饮食记录">
          {intake.data ? (
            <MealCard records={intake.data.meals} onMealPress={goToMeal} />
          ) : <IntakeStatus error={intake.error} onRetry={intake.reload} />}
        </HomeSection>
        <HomeSection title="运动记录">
          {workouts.data ? <WorkoutCard data={workouts.data} onWorkoutPress={goToWorkout} /> : (
            <WorkoutPanel>
              {workouts.error
                ? <><WorkoutError message={workouts.error} /><WorkoutAction label="重新加载训练" onPress={workouts.reload} tone="secondary" /></>
                : <WorkoutLoading label="正在读取训练…" />}
            </WorkoutPanel>
          )}
        </HomeSection>
        <HomeSection title="热量收支">
          <EnergyBalanceCard kcal={intake.data?.nutrition.kcal ?? null} hasMeals={Boolean(intake.data?.meals.length)} workouts={workouts.data} />
        </HomeSection>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    paddingTop: 24,
    paddingHorizontal: 20,
    paddingBottom: 32,
    gap: 22,
  },
  heading: {
    color: colors.text,
    fontSize: 32,
    fontWeight: '700',
    flexShrink: 1,
  },
  mark: {
    width: 44,
    height: 44,
    borderRadius: 15,
    backgroundColor: colors.primarySoft,
  },
});
