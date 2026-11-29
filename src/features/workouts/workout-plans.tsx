import { ChevronRight, Plus } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Keyboard, Pressable, Text, View } from 'react-native';

import { workoutPlanRepository } from '../../database/workout-repository';
import { parseDecimalInput } from '../../domain/nutrition';
import { validateWorkoutPlan } from '../../domain/workout-plan';
import type { WorkoutPlan, WorkoutPlanInput } from '../../domain/workout-plan';
import { colors } from '../../theme/colors';
import { ExercisePicker } from './exercise-picker';
import { WorkoutAction, WorkoutError, WorkoutField, WorkoutLoading, WorkoutPanel } from './workout-controls';
import { useWorkoutMovements, WorkoutDurationField, WorkoutMovementsFields } from './workout-form-fields';
import { toWorkoutMovement } from './workout-movement-form';

export function WorkoutPlans({ onSelect, onManual, onBusy, onViewChange }: {
  onSelect?: (plan: WorkoutPlan) => void;
  onManual?: () => void;
  onBusy: (busy: boolean) => void;
  onViewChange: () => void;
}) {
  const [result, setResult] = useState<WorkoutPlan[] | 'error' | null>(null);
  const [revision, setRevision] = useState(0);
  const [editor, setEditor] = useState<{ plan?: WorkoutPlan } | null>(null);
  useEffect(() => {
    let current = true;
    void workoutPlanRepository.listPlans().then(
      (plans) => { if (current) setResult(plans); },
      () => { if (current) setResult('error'); },
    );
    return () => { current = false; };
  }, [revision]);

  function reload() {
    setResult(null);
    setRevision((value) => value + 1);
  }

  function showEditor(value: typeof editor) {
    setEditor(value);
    onViewChange();
  }

  if (editor) return (
    <PlanEditor plan={editor.plan} onBusy={onBusy} onViewChange={onViewChange} onBack={() => showEditor(null)}
      onDone={() => { reload(); showEditor(null); }} />
  );

  return (
    <>
      <WorkoutPanel>
        {result === null ? <WorkoutLoading label="正在读取训练计划…" /> : result === 'error'
          ? <><WorkoutError message="训练计划暂时无法读取。" /><WorkoutAction label="重试" tone="secondary" onPress={reload} /></>
          : result.length ? result.map((plan) => (
            <Pressable key={plan.id} accessibilityRole="button" accessibilityLabel={`${onSelect ? '选择' : '编辑'}计划 ${plan.name}`}
              className="min-h-[54px] flex-row items-center gap-2 rounded-control bg-background px-3 py-2"
              onPress={() => onSelect ? onSelect(plan) : showEditor({ plan })}>
              <View className="min-w-0 flex-1 gap-1">
                <Text className="font-semibold text-text">{plan.name}</Text>
                <Text className="text-xs text-muted">{plan.durationMinutes} 分钟 · {plan.exercises.length} 个动作</Text>
              </View>
              <ChevronRight size={18} color={colors.muted} />
            </Pressable>
          )) : <Text className="text-sm leading-6 text-muted">还没有训练计划。把常练的动作和组次存成一套，下次可以直接选用。</Text>}
        <WorkoutAction label="新建训练计划" icon={Plus} tone={Array.isArray(result) && result.length ? 'secondary' : 'primary'} onPress={() => showEditor({})} />
      </WorkoutPanel>
      {onManual && <WorkoutAction label="手动记录一次训练" tone="secondary" onPress={onManual} />}
    </>
  );
}

function PlanEditor({ plan, onBack, onDone, onBusy, onViewChange }: {
  plan?: WorkoutPlan; onBack: () => void; onDone: () => void;
  onBusy: (busy: boolean) => void; onViewChange: () => void;
}) {
  const [name, setName] = useState(plan?.name ?? '');
  const [minutes, setMinutes] = useState(plan ? String(plan.durationMinutes) : '');
  const [mode, setMode] = useState<'edit' | 'picker' | 'delete'>('edit');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const draft = useWorkoutMovements(plan?.exercises ?? []);
  const durationMinutes = parseDecimalInput(minutes) ?? NaN;
  const validDuration = Number.isInteger(durationMinutes) && durationMinutes >= 1 && durationMinutes <= 1440;

  function switchMode(value: typeof mode) {
    setError(null);
    setMode(value);
    onViewChange();
  }

  async function write(operation: () => Promise<unknown>, failure: string) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    onBusy(true);
    try {
      await operation();
      onDone();
    } catch {
      setError(failure);
    } finally {
      lock.current = false;
      onBusy(false);
      setBusy(false);
    }
  }

  function save() {
    try {
      const input: WorkoutPlanInput = { name, durationMinutes, exercises: draft.movements.map(toWorkoutMovement) };
      validateWorkoutPlan(input);
      Keyboard.dismiss();
      void write(() => workoutPlanRepository.savePlan(input, plan?.id), '计划暂时无法保存，请重试。');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '请检查计划内容。');
    }
  }

  if (mode === 'picker') return <ExercisePicker onSelect={(exercise) => {
    draft.add(exercise);
    switchMode('edit');
  }} onBack={() => switchMode('edit')} onBusy={onBusy} backLabel="返回训练计划" forPlan />;

  if (mode === 'delete' && plan) return (
    <WorkoutPanel>
      <Text accessibilityRole="header" className="text-lg font-bold text-text">删除计划</Text>
      <Text className="text-sm leading-6 text-text">删除「{plan.name}」？已保存的训练记录会保留。</Text>
      <WorkoutError message={error} />
      <WorkoutAction label="确认删除计划" tone="danger" disabled={busy}
        onPress={() => void write(() => workoutPlanRepository.deletePlan(plan.id), '计划暂时无法删除，请重试。')} />
      <WorkoutAction label="取消删除" tone="secondary" disabled={busy} onPress={() => switchMode('edit')} />
    </WorkoutPanel>
  );

  return (
    <>
      <WorkoutPanel>
        <Text accessibilityRole="header" className="text-lg font-bold text-text">{plan ? '编辑训练计划' : '新建训练计划'}</Text>
        <WorkoutField label="计划名称" value={name} maxLength={60} placeholder="例如 腿部＋三头"
          disabled={busy} onChange={(value) => { setName(value); setError(null); }} />
      </WorkoutPanel>
      <WorkoutDurationField minutes={minutes} valid={validDuration} disabled={busy} planned
        onChange={(value) => { setMinutes(value); setError(null); }} />
      <WorkoutMovementsFields draft={draft} disabled={busy} canAdd onAdd={() => switchMode('picker')} onChange={() => setError(null)} />
      <WorkoutError message={error} />
      <WorkoutAction label={busy ? '正在保存…' : '保存计划'} disabled={busy} onPress={save} />
      <WorkoutAction label="返回计划列表" tone="secondary" disabled={busy} onPress={onBack} />
      {plan && <WorkoutAction label="删除计划" tone="danger" disabled={busy} onPress={() => switchMode('delete')} />}
    </>
  );
}
