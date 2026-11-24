import { useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';

import { workoutRepository } from '../../database/workout-repository';
import { formatLocalDateLabel, parseLocalDateKey } from '../../domain/local-date';
import { formatAmount, formatDecimalInput, parseDecimalInput } from '../../domain/nutrition';
import { activityLabels, exerciseCategoryLabels, intensityLabels, makeWorkoutTiming, validateWorkout, workoutActivities, workoutIntensities, workoutTimeFields } from '../../domain/workout';
import type { Exercise, WorkoutActivity, WorkoutExercise, WorkoutInput, WorkoutIntensity, WorkoutSession } from '../../domain/workout';
import { ExercisePicker } from './exercise-picker';
import { notifyWorkoutsChanged } from './use-daily-workouts';
import { WorkoutAction, WorkoutChoice, WorkoutError, WorkoutField, WorkoutPanel } from './workout-controls';

type SetDraft = { key: number; weight: string; reps: string };
type MovementDraft = Omit<WorkoutExercise, 'sets' | 'durationS'> & { key: number; duration: string; sets: SetDraft[] };
const activities = workoutActivities.map((value) => ({ value, label: activityLabels[value] }));
const intensities = workoutIntensities.map((value) => ({ value, label: intensityLabels[value] }));

function clock(value: Date) {
  return `${String(value.getHours()).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')}`;
}

function optionalNumber(input: string, error: string): number | null {
  if (!input.trim()) return null;
  const number = parseDecimalInput(input);
  if (number === null) throw new Error(error);
  return number;
}

function toMovement({ duration, sets, exerciseId, category, name }: MovementDraft): WorkoutExercise {
  const minutes = optionalNumber(duration, `请输入有效的${name}时长。`);
  return {
    exerciseId, category, name,
    durationS: minutes === null ? null : Math.round(minutes * 60),
    sets: sets.map(({ weight, reps }) => {
      const weightKg = parseDecimalInput(weight);
      const count = parseDecimalInput(reps);
      if (weightKg === null || count === null) throw new Error(`请填写${name}每组的重量和次数，自重可填 0 kg。`);
      return { weightKg, reps: count };
    }),
  };
}

export function WorkoutEditor({ day, session, onClose, onFinish, onBusy }: {
  day: string; session?: WorkoutSession; onClose: () => void; onFinish: () => void; onBusy: (busy: boolean) => void;
}) {
  const originalClock = session ? workoutTimeFields(session) : null;
  const [start, setStart] = useState(() => originalClock?.start ?? '');
  const [end, setEnd] = useState(() => originalClock?.end ?? '');
  const [activity, setActivity] = useState<WorkoutActivity>(session?.activity ?? 'strength');
  const [intensity, setIntensity] = useState<WorkoutIntensity>(session?.intensity ?? 'moderate');
  const [speed, setSpeed] = useState(session?.speedKmh == null ? '' : formatDecimalInput(session.speedKmh));
  const [movements, setMovements] = useState<MovementDraft[]>(() => (session?.exercises ?? []).map((exercise, index) => ({
    ...exercise, key: index, duration: exercise.durationS === null ? '' : formatDecimalInput(exercise.durationS / 60),
    sets: exercise.sets.map((set, key) => ({ key, weight: formatDecimalInput(set.weightKg), reps: String(set.reps) })),
  })));
  const nextKey = useRef(-1);
  const [mode, setMode] = useState<'detail' | 'edit' | 'picker'>(session ? 'detail' : 'edit');
  const [confirm, setConfirm] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lock = useRef(false);

  let timing: ReturnType<typeof makeWorkoutTiming> | null = null;
  let timingError = '请填写训练开始和结束时间。';
  try {
    timing = session && start === originalClock?.start && end === originalClock?.end ? session : makeWorkoutTiming(day, start, end);
  } catch (cause) {
    if (start && end && cause instanceof Error) timingError = cause.message;
  }

  async function commit(write: () => Promise<unknown>) {
    if (lock.current) return;
    lock.current = true;
    setPending(true);
    setError(null);
    onBusy(true);
    try {
      await write();
      notifyWorkoutsChanged();
      onFinish();
    } catch {
      setError('无法写入训练记录，请保留当前输入并重试。');
    } finally {
      lock.current = false;
      setPending(false);
      onBusy(false);
    }
  }

  function save() {
    try {
      if (!timing) throw new Error(timingError);
      const { localDate, timeZone, startAtMs, endAtMs, durationS } = timing;
      const input: WorkoutInput = {
        id: session?.id, localDate, timeZone, startAtMs, endAtMs, durationS, activity, intensity,
        speedKmh: activity === 'strength' ? null : optionalNumber(speed, '请输入有效的运动速度。'),
        exercises: movements.map(toMovement),
      };
      validateWorkout(input);
      void commit(() => workoutRepository.saveWorkout(input));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '请检查训练数据。');
    }
  }

  function updateMovement(key: number, update: (draft: MovementDraft) => MovementDraft) {
    setMovements((current) => current.map((item) => item.key === key ? update(item) : item));
  }

  function addExercise(exercise: Exercise) {
    const key = nextKey.current--;
    setMovements((items) => [...items, {
      key, exerciseId: exercise.id, name: exercise.name, category: exercise.category, duration: '',
      sets: exercise.category === 'cardio' ? [] : [{ key, weight: '', reps: '' }],
    }]);
    if (movements.length === 0 && exercise.category === 'cardio' && activity === 'strength') {
      if (/骑行/.test(exercise.name)) setActivity('cycle');
      else if (/跑/.test(exercise.name)) setActivity('run');
      else if (/步行|快走/.test(exercise.name)) setActivity('walk');
    }
    setMode('edit');
  }

  if (mode === 'picker') return <ExercisePicker onSelect={addExercise} onBack={() => setMode('edit')} onBusy={onBusy} />;
  if (mode === 'detail' && session) return (
    <>
      <WorkoutDetails session={session} />
      <WorkoutError message={error} />
      {confirm ? (
        <WorkoutPanel>
          <Text className="font-semibold text-text">删除这次训练和它的全部组次？</Text>
          <WorkoutAction label="确认删除训练" tone="danger" disabled={pending} onPress={() => void commit(() => workoutRepository.deleteWorkout(session.id))} />
          <WorkoutAction label="保留训练" tone="secondary" disabled={pending} onPress={() => setConfirm(false)} />
        </WorkoutPanel>
      ) : <>
        <WorkoutAction label="编辑训练" onPress={() => setMode('edit')} />
        <WorkoutAction label="删除训练" tone="danger" onPress={() => setConfirm(true)} />
      </>}
    </>
  );

  return (
    <>
      <WorkoutPanel>
        <Text accessibilityRole="header" className="text-lg font-bold text-text">训练时间</Text>
        <View className="flex-row gap-2">
          <View className="flex-1"><WorkoutField label="开始时间" value={start} onChange={setStart} maxLength={5} placeholder="例如 18:00" disabled={pending} /></View>
          <View className="flex-1"><WorkoutField label="结束时间" value={end} onChange={setEnd} maxLength={5} placeholder="例如 19:00" disabled={pending} /></View>
        </View>
        <Text className="text-xs leading-5 text-muted">
          {timing ? `时长 ${formatAmount(timing.durationS / 60)} 分钟` : '输入 24 小时制时间。结束早于开始时按次日计算。'}
        </Text>
        <WorkoutAction label="结束时间填现在" tone="secondary" disabled={pending} onPress={() => setEnd(clock(new Date()))} />
      </WorkoutPanel>
      <WorkoutPanel>
        <Text accessibilityRole="header" className="text-lg font-bold text-text">运动消耗估算</Text>
        <WorkoutChoice label="主要运动类型" values={activities} selected={activity} onSelect={setActivity} disabled={pending} />
        {activity !== 'strength' && <WorkoutField label="平均速度（km/h，可选）" value={speed} onChange={setSpeed} maxLength={12} keyboardType="decimal-pad" disabled={pending} />}
        {!(activity !== 'strength' && speed.trim()) && <WorkoutChoice label="运动强度" values={intensities} selected={intensity} onSelect={setIntensity} disabled={pending} />}
        <Text className="text-xs leading-5 text-muted">
          {activity === 'strength' ? '按整次训练的强度估算。重量和次数用于记录组次。' : '有速度时按参考速度档估算，否则用强度档。'}
        </Text>
      </WorkoutPanel>
      {movements.map((item) => (
        <WorkoutPanel key={item.key}>
          <View className="flex-row items-center gap-2">
            <Text className="flex-1 text-base font-bold text-text">{item.name} · {exerciseCategoryLabels[item.category]}</Text>
            <WorkoutAction label="移除动作" tone="danger" disabled={pending} onPress={() => setMovements((all) => all.filter(({ key }) => key !== item.key))} />
          </View>
          <WorkoutField label="动作时长（分钟，可选）" accessibilityLabel={`${item.name}动作时长`} value={item.duration} onChange={(duration) => updateMovement(item.key, (current) => ({ ...current, duration }))} maxLength={12} keyboardType="decimal-pad" disabled={pending} />
          {item.sets.map((set, index) => (
            <View key={set.key} className="flex-row items-end gap-2">
              <Text className="pb-3 text-xs text-muted">{index + 1} 组</Text>
              <View className="flex-1"><WorkoutField label="重量 kg" accessibilityLabel={`第 ${index + 1} 组重量`} value={set.weight} onChange={(weight) => updateMovement(item.key, (current) => ({ ...current, sets: current.sets.map((entry) => entry.key === set.key ? { ...entry, weight } : entry) }))} maxLength={12} keyboardType="decimal-pad" disabled={pending} /></View>
              <View className="flex-1"><WorkoutField label="次数" accessibilityLabel={`第 ${index + 1} 组次数`} value={set.reps} onChange={(reps) => updateMovement(item.key, (current) => ({ ...current, sets: current.sets.map((entry) => entry.key === set.key ? { ...entry, reps } : entry) }))} maxLength={4} keyboardType="number-pad" disabled={pending} /></View>
              <Pressable accessibilityRole="button" accessibilityLabel={`删除第 ${index + 1} 组`} className="h-12 w-11 items-center justify-center" disabled={pending}
                onPress={() => updateMovement(item.key, (current) => ({ ...current, sets: current.sets.filter(({ key }) => key !== set.key) }))}>
                <Trash2 size={17} color="#92372A" />
              </Pressable>
            </View>
          ))}
          <WorkoutAction label="增加一组" tone="secondary" disabled={pending} onPress={() => {
            const key = nextKey.current--;
            updateMovement(item.key, (current) => ({ ...current, sets: [...current.sets, { key, weight: '', reps: '' }] }));
          }} />
        </WorkoutPanel>
      ))}
      <WorkoutAction label="添加动作" icon={Plus} tone="secondary" disabled={pending} onPress={() => setMode('picker')} />
      <WorkoutError message={error} />
      <WorkoutAction label="保存训练" onPress={save} disabled={pending} />
      <WorkoutAction label="取消" tone="secondary" onPress={onClose} disabled={pending} />
    </>
  );
}

function WorkoutDetails({ session }: { session: WorkoutSession }) {
  const day = parseLocalDateKey(session.localDate);
  const { start, end } = workoutTimeFields(session);
  const { estimate } = session;
  return (
    <>
      <WorkoutPanel>
        <Text className="font-bold text-text">{day ? formatLocalDateLabel(day) : session.localDate} · {activityLabels[session.activity]}</Text>
        <Text className="text-sm text-muted">{start}–{end} · {formatAmount(session.durationS / 60)} 分钟</Text>
        <Text className="text-sm text-muted">{session.speedKmh === null ? intensityLabels[session.intensity] : `${formatAmount(session.speedKmh)} km/h`} · {estimate.met} MET</Text>
        <Text className="font-semibold text-primary">运动消耗估算 {estimate.grossKcal === null ? '待补体重' : `约 ${Math.round(estimate.grossKcal)} kcal`}</Text>
        <Text className="text-xs text-muted">
          {estimate.source}{estimate.weightKg === null ? '。录入体重后可编辑并重新保存此训练。' : ` · 体重 ${formatAmount(estimate.weightKg)} kg`}
        </Text>
      </WorkoutPanel>
      {session.exercises.map((item, index) => (
        <WorkoutPanel key={index}>
          <Text className="font-bold text-text">{item.name} · {exerciseCategoryLabels[item.category]}</Text>
          {item.durationS !== null && <Text className="text-sm text-muted">{formatAmount(item.durationS / 60)} 分钟</Text>}
          {item.sets.map((set, position) => (
            <Text key={position} className="text-sm text-muted">第 {position + 1} 组 · {formatAmount(set.weightKg)} kg × {set.reps} 次</Text>
          ))}
        </WorkoutPanel>
      ))}
    </>
  );
}
