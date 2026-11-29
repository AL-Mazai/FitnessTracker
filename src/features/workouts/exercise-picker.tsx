import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { workoutRepository } from '../../database/workout-repository';
import { exerciseCategories, exerciseCategoryLabels, isPlannedCardio } from '../../domain/workout';
import type { Exercise, ExerciseCategory } from '../../domain/workout';
import { WorkoutAction, WorkoutChoice, WorkoutError, WorkoutField, WorkoutLoading, WorkoutPanel } from './workout-controls';

const categories = exerciseCategories.map((value) => ({ value, label: exerciseCategoryLabels[value] }));
const filters = [{ value: 'all', label: '全部' } as const, ...categories];
const strengthCategories = categories.filter(({ value }) => value !== 'cardio');

export function ExercisePicker({ onSelect, onBack, onBusy, backLabel = '返回训练', forPlan = false }: {
  onSelect: (exercise: Exercise) => void;
  onBack: () => void;
  onBusy: (busy: boolean) => void;
  backLabel?: string;
  forPlan?: boolean;
}) {
  const [items, setItems] = useState<Exercise[] | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ExerciseCategory | 'all'>('all');
  const [custom, setCustom] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ExerciseCategory>('chest');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);

  useEffect(() => {
    let active = true;
    void workoutRepository.listExercises().then(
      (data) => { if (active) { setItems(data); setLoadError(false); } },
      () => { if (active) setLoadError(true); },
    );
    return () => { active = false; };
  }, [attempt]);

  async function save() {
    if (lock.current) return;
    lock.current = true;
    setSaving(true);
    setError(null);
    onBusy(true);
    try {
      onSelect(await workoutRepository.createExercise(name, category));
    } catch (cause) {
      setError(cause instanceof Error && /动作名称|同名动作/.test(cause.message) ? cause.message : '动作保存失败，请重试。');
    } finally {
      lock.current = false;
      setSaving(false);
      onBusy(false);
    }
  }

  if (custom) return (
    <WorkoutPanel>
      <Text accessibilityRole="header" className="text-lg font-bold text-text">自定义动作</Text>
      <WorkoutField label="动作名称" value={name} onChange={setName} maxLength={60} disabled={saving} />
      <WorkoutChoice label="动作分类" values={forPlan ? strengthCategories : categories} selected={category} onSelect={setCategory} disabled={saving} />
      <WorkoutError message={error} />
      <WorkoutAction label="保存动作并选用" onPress={() => void save()} disabled={saving} />
      <WorkoutAction label="返回动作库" onPress={() => setCustom(false)} tone="secondary" disabled={saving} />
    </WorkoutPanel>
  );

  const term = query.trim().toLowerCase();
  const visible = items?.filter((item) => {
    if (forPlan && item.category === 'cardio' &&
      (item.id === 'exercise-run' || !isPlannedCardio({ ...item, exerciseId: item.id }))) return false;
    return (filter === 'all' || item.category === filter) && item.name.toLowerCase().includes(term);
  });
  return (
    <WorkoutPanel>
      <Text accessibilityRole="header" className="text-lg font-bold text-text">动作库</Text>
      <WorkoutField label="搜索动作" value={query} onChange={setQuery} maxLength={60} placeholder="例如卧推" />
      <WorkoutChoice label="按部位筛选" values={filters} selected={filter} onSelect={setFilter} />
      {(!forPlan || filter !== 'cardio') && <WorkoutAction label="新建自定义动作" tone="secondary" onPress={() => {
        setName(query.trim());
        setCategory(filter === 'all' ? 'chest' : filter);
        setError(null);
        setCustom(true);
      }} />}
      {loadError && <><WorkoutError message="动作库暂时无法读取。" /><WorkoutAction label="重试" onPress={() => setAttempt((value) => value + 1)} /></>}
      {!items && !loadError && <WorkoutLoading label="正在读取动作…" />}
      {visible?.length === 0 && <Text className="text-sm text-muted">没有找到匹配的动作。</Text>}
      {visible?.map((item) => (
        <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`选择${item.name}`}
          className="min-h-[48px] flex-row items-center gap-3 rounded-control bg-background px-3"
          onPress={() => onSelect(item)}
        >
          <Text className="flex-1 font-semibold text-text">{item.name}</Text>
          <View><Text className="text-xs text-muted">{exerciseCategoryLabels[item.category]}</Text></View>
        </Pressable>
      ))}
      <WorkoutAction label={backLabel} tone="secondary" onPress={onBack} />
    </WorkoutPanel>
  );
}
