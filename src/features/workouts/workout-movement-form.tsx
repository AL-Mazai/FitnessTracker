import { Trash2 } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';

import { formatDecimalInput, parseDecimalInput } from '../../domain/nutrition';
import { exerciseCategoryLabels, isValidWorkoutSet, maxWorkoutSetCount, repeatWorkoutSets } from '../../domain/workout';
import type { WorkoutExercise, WorkoutSet } from '../../domain/workout';
import { WorkoutAction, WorkoutField, WorkoutPanel } from './workout-controls';

type SetFields = { weight: string; reps: string };
type SetRow = SetFields & { key: number };
type StrengthDraft = ({ mode: 'uniform'; count: string } & SetFields) | { mode: 'individual'; rows: SetRow[]; expanded: boolean };
export type MovementDraft = Omit<WorkoutExercise, 'durationS' | 'sets'> & {
  key: number;
  duration: string | null;
  strength: StrengthDraft | null;
};

function fields({ weightKg, reps }: WorkoutSet): SetFields {
  return { weight: formatDecimalInput(weightKg), reps: String(reps) };
}

function toSet({ weight, reps }: SetFields): WorkoutSet {
  return { weightKg: parseDecimalInput(weight) ?? NaN, reps: parseDecimalInput(reps) ?? NaN };
}

function uniformSets(draft: Extract<StrengthDraft, { mode: 'uniform' }>) {
  return repeatWorkoutSets(parseDecimalInput(draft.count) ?? NaN, toSet(draft));
}

export function makeMovementDraft({ sets, durationS, ...movement }: WorkoutExercise, key: number): MovementDraft {
  const [first] = sets;
  let strength: StrengthDraft | null = null;
  if (sets.length || movement.category !== 'cardio') {
    strength = !first || (sets.length <= maxWorkoutSetCount && sets.every((set) => set.weightKg === first.weightKg && set.reps === first.reps))
      ? { mode: 'uniform', count: String(sets.length || 1), ...(first ? fields(first) : { weight: '', reps: '' }) }
      : { mode: 'individual', rows: sets.map((set, index) => ({ key: index, ...fields(set) })), expanded: false };
  }
  return { ...movement, key, duration: durationS === null ? null : formatDecimalInput(durationS / 60), strength };
}

export function toWorkoutMovement({ exerciseId, category, name, duration, strength }: MovementDraft): WorkoutExercise {
  const minutes = duration?.trim() ? parseDecimalInput(duration) ?? NaN : null;
  let sets: WorkoutSet[] = [];
  try {
    if (strength?.mode === 'uniform') sets = uniformSets(strength);
    else if (strength) sets = strength.rows.map(toSet);
  } catch (cause) {
    if (cause instanceof Error) throw new Error(`${name}：${cause.message}`);
    throw cause;
  }
  return { exerciseId, category, name, durationS: minutes === null ? null : Math.round(minutes * 60), sets };
}

export function WorkoutMovementForm({ draft, onChange, onRemove, disabled }: {
  draft: MovementDraft; onChange: (draft: MovementDraft) => void; onRemove: () => void; disabled: boolean;
}) {
  const { strength, duration, name, category } = draft;
  const changeStrength = (value: StrengthDraft) => onChange({ ...draft, strength: value });
  const firstSet = strength?.mode === 'individual' ? strength.rows[0] : strength;
  const groupCount = strength?.mode === 'individual' ? String(strength.rows.length) : strength?.count;

  function changeSet(rowKey: number, patch: Partial<SetFields>) {
    if (strength?.mode !== 'individual') return;
    changeStrength({ ...strength, rows: strength.rows.map((row) => row.key === rowKey ? { ...row, ...patch } : row) });
  }

  function changeCompactSet(patch: Partial<SetFields>) {
    if (strength?.mode === 'uniform') changeStrength({ ...strength, ...patch });
    else if (strength?.rows[0]) changeSet(strength.rows[0].key, patch);
  }

  return (
    <WorkoutPanel>
      <View className="flex-row items-center gap-2">
        <View className="flex-1 gap-1">
          <Text className="text-base font-bold text-text">{name}</Text>
          <Text className="text-xs text-muted">{exerciseCategoryLabels[category]}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={`移除${name}`} className="h-11 w-11 items-center justify-center rounded-control bg-[#F9EBE7]"
          disabled={disabled} onPress={onRemove}>
          <Trash2 size={17} color="#92372A" />
        </Pressable>
      </View>
      {duration !== null && (
        <WorkoutField label="原动作时长（分钟，可选）" value={duration} onChange={(value) => onChange({ ...draft, duration: value })}
          maxLength={12} keyboardType="decimal-pad" disabled={disabled} />
      )}
      {strength && (strength.mode === 'uniform' || !strength.expanded) && (
        <View className="flex-row gap-2">
          <View className="flex-1"><WorkoutField label="首组重量 kg" value={firstSet?.weight ?? ''} onChange={(weight) => changeCompactSet({ weight })}
            maxLength={12} keyboardType="decimal-pad" placeholder="0" disabled={disabled || !firstSet} /></View>
          <View className="flex-1"><WorkoutField label="组数" value={groupCount ?? ''} onChange={(count) => {
            if (strength.mode === 'uniform') changeStrength({ ...strength, count });
          }} maxLength={3} keyboardType="number-pad" disabled={disabled || strength.mode === 'individual'} /></View>
          <View className="flex-1"><WorkoutField label="首组次数" value={firstSet?.reps ?? ''} onChange={(reps) => changeCompactSet({ reps })}
            maxLength={4} keyboardType="number-pad" placeholder="10" disabled={disabled || !firstSet} /></View>
        </View>
      )}
      {strength?.mode === 'uniform' && (
        <WorkoutAction label="逐组调整" tone="secondary" expanded={false} disabled={disabled || !canExpand(strength)} onPress={() => {
          changeStrength({ mode: 'individual', rows: uniformSets(strength).map((set, index) => ({ key: index, ...fields(set) })), expanded: true });
        }} />
      )}
      {strength?.mode === 'individual' && (
        <WorkoutAction label={strength.expanded ? '收起组次' : '逐组调整'} tone="secondary" expanded={strength.expanded}
          disabled={disabled} onPress={() => changeStrength({ ...strength, expanded: !strength.expanded })} />
      )}
      {strength?.mode === 'individual' && strength.expanded && (
        <>
          {strength.rows.map((row, index) => {
            return (
              <View key={row.key} className="flex-row items-end gap-2">
                <Text className="pb-3 text-xs text-muted">{index + 1} 组</Text>
                <View className="flex-1"><WorkoutField label="重量 kg" accessibilityLabel={`第 ${index + 1} 组重量`} value={row.weight}
                  onChange={(weight) => changeSet(row.key, { weight })} maxLength={12} keyboardType="decimal-pad" disabled={disabled} /></View>
                <View className="flex-1"><WorkoutField label="次数" accessibilityLabel={`第 ${index + 1} 组次数`} value={row.reps}
                  onChange={(reps) => changeSet(row.key, { reps })} maxLength={4} keyboardType="number-pad" disabled={disabled} /></View>
                <Pressable accessibilityRole="button" accessibilityLabel={`删除第 ${index + 1} 组`} className="h-12 w-11 items-center justify-center" disabled={disabled}
                  onPress={() => changeStrength({ ...strength, rows: strength.rows.filter(({ key }) => key !== row.key) })}>
                  <Trash2 size={17} color="#92372A" />
                </Pressable>
              </View>
            );
          })}
          <WorkoutAction label="增加一组" tone="secondary" disabled={disabled || strength.rows.length >= maxWorkoutSetCount} onPress={() => {
            const last = strength.rows.at(-1);
            const key = Math.max(-1, ...strength.rows.map((item) => item.key)) + 1;
            const row = { weight: last?.weight ?? '', reps: last?.reps ?? '', key };
            changeStrength({ ...strength, rows: [...strength.rows, row] });
          }} />
        </>
      )}
    </WorkoutPanel>
  );
}

function canExpand(draft: Extract<StrengthDraft, { mode: 'uniform' }>) {
  const count = parseDecimalInput(draft.count);
  return count !== null && Number.isInteger(count) && count >= 1 && count <= maxWorkoutSetCount && isValidWorkoutSet(toSet(draft));
}
