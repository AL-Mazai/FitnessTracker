import { Plus } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Keyboard, Text } from 'react-native';

import { workoutRepository } from '../../database/workout-repository';
import { formatLocalDateLabel, parseLocalDateKey } from '../../domain/local-date';
import { formatAmount, formatDecimalInput, parseDecimalInput } from '../../domain/nutrition';
import { estimateWorkoutForSave, exerciseCategoryLabels, makeWorkoutDuration, validateWorkout, workoutSessionLabel, workoutTimeFields } from '../../domain/workout';
import type { Exercise, WorkoutInput, WorkoutSession } from '../../domain/workout';
import { ExercisePicker } from './exercise-picker';
import { notifyWorkoutsChanged } from './use-daily-workouts';
import { useWorkoutProfile } from './use-workout-profile';
import { WorkoutAction, WorkoutChoice, WorkoutError, WorkoutField, WorkoutPanel } from './workout-controls';
import { makeMovementDraft, toWorkoutMovement, WorkoutMovementForm } from './workout-movement-form';

const durations = [15, 30, 45, 60, 90].map((minutes) => ({ value: String(minutes), label: String(minutes) }));

export function WorkoutEditor({ day, session, onClose, onFinish, onBusy, onPickerOpen }: {
  day: string;
  session?: WorkoutSession;
  onClose: () => void;
  onFinish: () => void;
  onBusy: (busy: boolean) => void;
  onPickerOpen: () => void;
}) {
  const profile = useWorkoutProfile();
  const [minutes, setMinutes] = useState(session ? formatDecimalInput(session.durationS / 60) : '');
  const [movements, setMovements] = useState(() => (session?.exercises ?? []).map(makeMovementDraft));
  const nextKey = useRef(-1);
  const [mode, setMode] = useState<'detail' | 'edit' | 'picker'>(session ? 'detail' : 'edit');
  const [confirm, setConfirm] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lock = useRef(false);

  const duration = parseDecimalInput(minutes);
  const originalDuration = session !== undefined && minutes === formatDecimalInput(session.durationS / 60);
  const canAdd = originalDuration || (duration !== null && Number.isInteger(duration) && duration >= 1 && duration <= 1440);

  function makeInput(): WorkoutInput {
    const timing = originalDuration ? session : makeWorkoutDuration(day, duration ?? NaN, new Date(), session);
    const { localDate, timeZone, startAtMs, endAtMs, durationS } = timing;
    const exercises = movements.map(toWorkoutMovement);
    const base = { id: session?.id, localDate, timeZone, startAtMs, endAtMs, durationS, exercises };
    const input: WorkoutInput = !session || session.estimate.version === 2
      ? { ...base, estimationMode: 'automatic' }
      : { ...base, activity: session.activity, intensity: session.intensity, speedKmh: session.speedKmh };
    validateWorkout(input);
    return input;
  }

  let preview: ReturnType<typeof estimateWorkoutForSave> | null = null;
  if (mode === 'edit' && canAdd && movements.length) {
    try {
      preview = estimateWorkoutForSave(makeInput(), profile.data?.weightKg ?? null, session);
    } catch {
      // Incomplete inputs show validation on save.
    }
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
      const input = makeInput();
      Keyboard.dismiss();
      void commit(() => workoutRepository.saveWorkout(input));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '请检查训练数据。');
    }
  }

  function addExercise(exercise: Exercise) {
    const key = nextKey.current--;
    const draft = makeMovementDraft({ exerciseId: exercise.id, name: exercise.name, category: exercise.category, durationS: null, sets: [] }, key);
    setMovements((items) => [...items, draft]);
    setMode('edit');
    setError(null);
  }

  function changeMinutes(value: string) {
    setMinutes(value);
    setError(null);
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
        <Text accessibilityRole="header" className="text-lg font-bold text-text">训练总时长</Text>
        <WorkoutChoice label="总时长快捷选项（分钟）" values={durations} selected={minutes} onSelect={changeMinutes} disabled={pending} />
        <WorkoutField label="总时长（分钟）" value={minutes} onChange={changeMinutes} maxLength={4}
          keyboardType="number-pad" placeholder="选择上方时长或输入分钟数" disabled={pending} />
        {minutes !== '' && !canAdd && <WorkoutError message="请输入 1 至 1440 分钟的整数。" />}
      </WorkoutPanel>
      {movements.map((item) => (
        <WorkoutMovementForm key={item.key} draft={item} disabled={pending} onChange={(draft) => {
          setMovements((all) => all.map((current) => current.key === draft.key ? draft : current));
          setError(null);
        }} onRemove={() => {
          setMovements((all) => all.filter(({ key }) => key !== item.key));
          setError(null);
        }} />
      ))}
      <WorkoutAction label="添加动作" icon={Plus} tone="secondary" disabled={pending || !canAdd} onPress={() => {
        Keyboard.dismiss();
        onPickerOpen();
        setMode('picker');
      }} />
      {preview && (
        <WorkoutPanel>
          <Text className="font-semibold text-text">运动消耗估算</Text>
          <Text className="text-lg font-bold text-primary">
            {preview.grossKcal === null ? '待补体重' : `约 ${Math.round(preview.grossKcal)} kcal`}
          </Text>
          <Text className="text-xs leading-5 text-muted">
            {preview.weightKg === null ? '可在首页身体资料填写体重，再编辑并保存这条训练。' :
              `${formatAmount(preview.met)} MET · 估算体重 ${formatAmount(preview.weightKg)} kg`}
          </Text>
        </WorkoutPanel>
      )}
      <WorkoutError message={error} />
      <WorkoutAction label={pending ? '正在保存…' : '保存训练'} onPress={save} disabled={pending || !canAdd || !movements.length} />
      <WorkoutAction label="取消" tone="secondary" onPress={onClose} disabled={pending} />
    </>
  );
}

function WorkoutDetails({ session }: { session: WorkoutSession }) {
  const day = parseLocalDateKey(session.localDate);
  const { estimate } = session;
  const clock = estimate.version === 1 ? workoutTimeFields(session) : null;
  return (
    <>
      <WorkoutPanel>
        <Text className="font-bold text-text">{day ? formatLocalDateLabel(day) : session.localDate} · {workoutSessionLabel(session)}</Text>
        <Text className="text-sm text-muted">{clock && `${clock.start}–${clock.end} · `}{formatAmount(session.durationS / 60)} 分钟</Text>
        <Text className="text-sm text-muted">{session.speedKmh !== null && `${formatAmount(session.speedKmh)} km/h · `}{formatAmount(estimate.met)} MET</Text>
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
