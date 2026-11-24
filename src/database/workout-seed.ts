import type { Exercise, ExerciseCategory } from '../domain/workout.ts';

const seed = (id: string, name: string, category: ExerciseCategory): Exercise => ({ id, name, category, sourceType: 'builtin' });
export const builtinExercises: Exercise[] = [
  seed('exercise-bench-press', '杠铃卧推', 'chest'), seed('exercise-push-up', '俯卧撑', 'chest'),
  seed('exercise-row', '杠铃划船', 'back'), seed('exercise-pull-up', '引体向上', 'back'),
  seed('exercise-overhead-press', '哑铃肩推', 'shoulders'), seed('exercise-lateral-raise', '哑铃侧平举', 'shoulders'),
  seed('exercise-curl', '哑铃弯举', 'arms'), seed('exercise-triceps', '绳索下压', 'arms'),
  seed('exercise-squat', '杠铃深蹲', 'legs'), seed('exercise-deadlift', '硬拉', 'legs'),
  seed('exercise-plank', '平板支撑', 'core'), seed('exercise-crunch', '卷腹', 'core'),
  seed('exercise-walk', '快走', 'cardio'), seed('exercise-run', '跑步机跑步', 'cardio'),
  seed('exercise-cycle', '室内骑行', 'cardio'),
];
