import { Plus } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Keyboard, Text } from 'react-native';

import type { Exercise, WorkoutExercise } from '../../domain/workout';
import { WorkoutAction, WorkoutChoice, WorkoutError, WorkoutField, WorkoutPanel } from './workout-controls';
import { makeMovementDraft, WorkoutMovementForm } from './workout-movement-form';
import type { MovementDraft } from './workout-movement-form';

const durations = [15, 30, 45, 60, 90].map((minutes) => ({ value: String(minutes), label: String(minutes) }));

export function useWorkoutMovements(exercises: WorkoutExercise[]) {
  const [movements, setMovements] = useState(() => exercises.map(makeMovementDraft));
  const nextKey = useRef(-1);
  return {
    movements,
    add(exercise: Exercise) {
      const key = nextKey.current--;
      const draft = makeMovementDraft({ exerciseId: exercise.id, name: exercise.name, category: exercise.category, durationS: null, sets: [] }, key);
      setMovements((items) => [...items, draft]);
    },
    update(draft: MovementDraft) {
      setMovements((items) => items.map((item) => item.key === draft.key ? draft : item));
    },
    remove(key: number) {
      setMovements((items) => items.filter((item) => item.key !== key));
    },
  };
}

export function WorkoutDurationField({ minutes, onChange, valid, disabled, planned = false }: {
  minutes: string; onChange: (value: string) => void; valid: boolean; disabled: boolean; planned?: boolean;
}) {
  return (
    <WorkoutPanel>
      <Text accessibilityRole="header" className="text-lg font-bold text-text">训练总时长</Text>
      {!planned && <WorkoutChoice label="总时长快捷选项（分钟）" values={durations} selected={minutes} onSelect={onChange} disabled={disabled} />}
      <WorkoutField label="总时长（分钟）" value={minutes} onChange={onChange} maxLength={4}
        keyboardType="number-pad" placeholder={planned ? '例如 75' : '选择上方时长或输入分钟数'} disabled={disabled} />
      {planned && <Text className="text-xs text-muted">填写整场训练用时，包含组间休息。</Text>}
      {minutes !== '' && !valid && <WorkoutError message="请输入 1 至 1440 分钟的整数。" />}
    </WorkoutPanel>
  );
}

export function WorkoutMovementsFields({ draft, onAdd, onChange, disabled, canAdd }: {
  draft: ReturnType<typeof useWorkoutMovements>; onAdd: () => void; onChange: () => void; disabled: boolean; canAdd: boolean;
}) {
  return (
    <>
      {draft.movements.map((item) => (
        <WorkoutMovementForm key={item.key} draft={item} disabled={disabled} onChange={(updated) => {
          draft.update(updated);
          onChange();
        }} onRemove={() => {
          draft.remove(item.key);
          onChange();
        }} />
      ))}
      <WorkoutAction label="添加动作" icon={Plus} tone="secondary" disabled={disabled || !canAdd} onPress={() => {
        Keyboard.dismiss();
        onAdd();
      }} />
    </>
  );
}
