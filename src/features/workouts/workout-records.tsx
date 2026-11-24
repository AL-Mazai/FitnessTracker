import { useEffect, useState } from 'react';
import { Activity, Dumbbell, Pencil, Plus, Trash2 } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';

import { workoutRepository } from '../../database/workout-repository';
import { formatAmount, formatDecimalInput, parseDecimalInput } from '../../domain/nutrition';
import { activityLabels, exerciseCategories, exerciseCategoryLabels, intensityLabels, makeWorkoutTiming, workoutActivities, workoutIntensities } from '../../domain/workout';
import type { Exercise, ExerciseCategory, WorkoutActivity, WorkoutInput, WorkoutIntensity, WorkoutSession, WorkoutSet } from '../../domain/workout';
import { colors } from '../../theme/colors';
import { notifyWorkoutsChanged, useDailyWorkouts } from './use-daily-workouts';
import { WorkoutAction, WorkoutChoice, WorkoutError, WorkoutField, WorkoutLoading, WorkoutPanel } from './workout-controls';

type Props = { day: string; recordId?: string; openAdd?: boolean; request?: string; onProfile: () => void };
type DraftExercise = { exerciseId: string | null; name: string; category: ExerciseCategory; durationS: number | null; sets: WorkoutSet[] };

export function WorkoutRecords({ day, recordId, openAdd, request, onProfile }: Props) {
  const { data, error, loading, reload } = useDailyWorkouts(day);
  const [manualEditor, setManualEditor] = useState<string | 'new' | null>(null);
  const editor = manualEditor ?? (recordId ?? (openAdd ? 'new' : null));
  if (loading && !data) return <WorkoutPanel><WorkoutLoading label="正在读取训练记录…" /></WorkoutPanel>;
  if (error) return <WorkoutPanel><WorkoutError message={error} /><WorkoutAction label="重新加载训练记录" tone="secondary" onPress={reload} /></WorkoutPanel>;
  if (!data) return null;
  const selected = editor === 'new' ? undefined : data.sessions.find((session) => session.id === editor);
  return <View className="gap-4">
    <WorkoutPanel>
      <View className="flex-row items-center gap-2"><Activity color={colors.primary} size={19} /><Text className="flex-1 text-lg font-bold text-text">训练记录</Text><Text className="text-xs text-muted">估算值</Text></View>
      {data.sessions.length === 0 && <Text className="text-sm leading-6 text-muted">这天还没有训练记录。</Text>}
      {data.sessions.map((session) => <SessionRow key={session.id} session={session} onEdit={() => setManualEditor(session.id)} onDelete={async () => { await workoutRepository.deleteWorkout(session.id); notifyWorkoutsChanged(); }} />)}
      <WorkoutAction label="添加训练" icon={Plus} onPress={() => setManualEditor('new')} />
      <WorkoutAction label="完善身体资料" tone="secondary" onPress={onProfile} />
    </WorkoutPanel>
    {editor && <WorkoutEditor day={day} session={selected} onClose={() => setManualEditor(null)} onSaved={() => { setManualEditor(null); notifyWorkoutsChanged(); }} />}
  </View>;
}

function SessionRow({ session, onEdit, onDelete }: { session: WorkoutSession; onEdit: () => void; onDelete: () => Promise<void> }) {
  const [confirm, setConfirm] = useState(false);
  return <View className="gap-2 rounded-control bg-background p-3">
    <View className="flex-row items-start gap-2"><View className="flex-1"><Text className="font-bold text-text">{activityLabels[session.activity]} · {intensityLabels[session.intensity]}</Text><Text className="text-xs text-muted">{new Date(session.startAtMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {Math.round(session.durationS / 60)} 分钟</Text></View><Pressable accessibilityLabel="编辑训练" className="h-11 w-11 items-center justify-center" onPress={onEdit}><Pencil color={colors.primary} size={18} /></Pressable><Pressable accessibilityLabel="删除训练" className="h-11 w-11 items-center justify-center" onPress={() => setConfirm(true)}><Trash2 color="#92372A" size={18} /></Pressable></View>
    <Text className="text-sm text-muted">{session.exercises.map((exercise) => exercise.name).join('、')}</Text>
    <Text className="text-xs text-muted">运动消耗估算 {session.estimate.grossKcal === null ? '待完善' : `${formatAmount(session.estimate.grossKcal)} kcal`} · MET {session.estimate.met}</Text>
    {confirm && <View className="gap-2"><Text className="text-sm text-text">删除这次训练？</Text><WorkoutAction label="确认删除" tone="danger" onPress={async () => { await onDelete(); setConfirm(false); }} /><WorkoutAction label="保留记录" tone="secondary" onPress={() => setConfirm(false)} /></View>}
  </View>;
}

function WorkoutEditor({ day, session, onClose, onSaved }: { day: string; session?: WorkoutSession; onClose: () => void; onSaved: () => void }) {
  const [start, setStart] = useState(session ? new Date(session.startAtMs).toTimeString().slice(0, 5) : '18:00');
  const [end, setEnd] = useState(session ? new Date(session.endAtMs).toTimeString().slice(0, 5) : '19:00');
  const [activity, setActivity] = useState<WorkoutActivity>(session?.activity ?? 'strength');
  const [intensity, setIntensity] = useState<WorkoutIntensity>(session?.intensity ?? 'moderate');
  const [speed, setSpeed] = useState(session?.speedKmh == null ? '' : formatDecimalInput(session.speedKmh));
  const [exercises, setExercises] = useState<DraftExercise[]>(session?.exercises.map((item) => ({ exerciseId: item.exerciseId, name: item.name, category: item.category, durationS: item.durationS, sets: item.sets })) ?? []);
  const [catalog, setCatalog] = useState<Exercise[]>([]); const [exerciseQuery, setExerciseQuery] = useState(''); const [error, setError] = useState<string | null>(null); const [saving, setSaving] = useState(false);
  useEffect(() => { void workoutRepository.listExercises(exerciseQuery).then(setCatalog).catch(() => setError('动作库读取失败，请重试。')); }, [exerciseQuery]);
  function addExercise(exercise: Exercise) { if (exercises.some((item) => item.exerciseId === exercise.id)) return; setExercises((items) => [...items, { exerciseId: exercise.id, name: exercise.name, category: exercise.category, durationS: null, sets: [{ weightKg: 0, reps: 1 }] }]); }
  function updateSet(exerciseIndex: number, setIndex: number, key: keyof WorkoutSet, value: string) { const number = parseDecimalInput(value); if (number === null) return; setExercises((items) => items.map((item, index) => index === exerciseIndex ? { ...item, sets: item.sets.map((set, current) => current === setIndex ? { ...set, [key]: key === 'reps' ? Math.round(number) : number } : set) } : item)); }
  async function save() { try { setError(null); const timing = makeWorkoutTiming(day, start, end); const input: WorkoutInput = { id: session?.id, ...timing, activity, intensity, speedKmh: speed.trim() ? parseDecimalInput(speed) : null, exercises }; setSaving(true); await workoutRepository.saveWorkout(input); onSaved(); } catch (cause) { setError(cause instanceof Error ? cause.message : '训练保存失败，请重试。'); } finally { setSaving(false); } }
  return <View className="gap-4 rounded-card border border-primarySoft bg-surface p-4"><Text className="text-xl font-bold text-text">{session ? '编辑训练' : '添加训练'}</Text><View className="flex-row gap-2"><View className="flex-1"><WorkoutField label="开始" value={start} onChange={setStart} maxLength={5} placeholder="18:00" /></View><View className="flex-1"><WorkoutField label="结束" value={end} onChange={setEnd} maxLength={5} placeholder="19:00" /></View></View><WorkoutChoice label="运动类型" values={workoutActivities.map((value) => ({ value, label: activityLabels[value] }))} selected={activity} onSelect={setActivity} /><WorkoutChoice label="强度" values={workoutIntensities.map((value) => ({ value, label: intensityLabels[value] }))} selected={intensity} onSelect={setIntensity} />{activity !== 'strength' && <WorkoutField label="速度（km/h，可选）" value={speed} onChange={setSpeed} maxLength={8} keyboardType="decimal-pad" />}
    <WorkoutField label="搜索动作" value={exerciseQuery} onChange={setExerciseQuery} maxLength={40} placeholder="例如卧推" />
    <View className="flex-row flex-wrap gap-2">{catalog.slice(0, 12).map((exercise) => <Pressable key={exercise.id} accessibilityRole="button" accessibilityLabel={`添加${exercise.name}`} className="rounded-control bg-primarySoft px-3 py-2" onPress={() => addExercise(exercise)}><Text className="text-sm font-semibold text-primary">{exercise.name}</Text></Pressable>)}</View>
    {exercises.map((exercise, exerciseIndex) => <View key={`${exercise.exerciseId ?? exercise.name}-${exerciseIndex}`} className="gap-2 rounded-control bg-background p-3"><View className="flex-row items-center gap-2"><Dumbbell color={colors.primary} size={17} /><Text className="flex-1 font-bold text-text">{exercise.name}</Text><Pressable accessibilityLabel={`移除${exercise.name}`} onPress={() => setExercises((items) => items.filter((_, index) => index !== exerciseIndex))}><Trash2 color="#92372A" size={17} /></Pressable></View>{exercise.sets.map((set, setIndex) => <View key={setIndex} className="flex-row items-end gap-2"><Text className="w-10 pb-3 text-xs text-muted">第{setIndex + 1}组</Text><View className="flex-1"><WorkoutField label="重量 kg" value={formatDecimalInput(set.weightKg)} onChange={(value) => updateSet(exerciseIndex, setIndex, 'weightKg', value)} maxLength={8} keyboardType="decimal-pad" /></View><View className="flex-1"><WorkoutField label="次数" value={String(set.reps)} onChange={(value) => updateSet(exerciseIndex, setIndex, 'reps', value)} maxLength={5} keyboardType="number-pad" /></View></View>)}<WorkoutAction label="增加一组" tone="secondary" onPress={() => setExercises((items) => items.map((item, index) => index === exerciseIndex ? { ...item, sets: [...item.sets, { weightKg: 0, reps: 1 }] } : item))} /></View>)}
    <WorkoutError message={error} /><WorkoutAction label={saving ? '正在保存…' : '保存训练'} onPress={() => void save()} disabled={saving} /><WorkoutAction label="取消" tone="secondary" onPress={onClose} disabled={saving} />
  </View>;
}
