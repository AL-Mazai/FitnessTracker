import { useRouter } from 'expo-router';
import { Activity } from 'lucide-react-native';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors } from '../../theme/colors';
import { HomeDateControl, useHomeDay } from './home-date-control';
import { HomeSection } from './home-panel';
import { NutritionCard } from './nutrition-card';
import { EnergyBalanceCard, MealCard, WorkoutCard } from './record-cards';
import type { Meal } from './record-cards';

export default function HomeScreen() {
  const router = useRouter();
  const selectedDate = useHomeDay();
  const { day, today } = selectedDate;

  function goToMeal(meal: Meal) {
    router.navigate({ pathname: '/record', params: { entry: 'meal', date: day, meal } });
  }

  function goToWorkout() {
    router.navigate({ pathname: '/record', params: { entry: 'workout', date: day } });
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

        <HomeSection title="营养摄入">
          <NutritionCard />
        </HomeSection>
        <HomeSection title="饮食记录">
          <MealCard onMealPress={goToMeal} />
        </HomeSection>
        <HomeSection title="运动记录">
          <WorkoutCard onWorkoutPress={goToWorkout} />
        </HomeSection>
        <HomeSection title="热量收支">
          <EnergyBalanceCard />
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
