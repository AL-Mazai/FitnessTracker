import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react-native';
import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { FeatureScreen } from '../../components/feature-screen';
import { IntakeStatus } from '../../components/intake-status';
import { nutritionRepository } from '../../database/nutrition-repository';
import { formatLocalDateLabel, parseLocalDateKey, toLocalDateKey } from '../../domain/local-date';
import { formatAmount, formatDecimalInput, parseDecimalInput, validateGoals, validateWaterVolume } from '../../domain/nutrition';
import type { DailyIntake, NutritionGoals, WaterRecord } from '../../domain/nutrition';
import { colors } from '../../theme/colors';
import { notifyIntakeChanged, useDailyIntake } from './use-daily-intake';

const goalFields = [
  { key: 'kcal', label: '热量目标（kcal）' },
  { key: 'proteinG', label: '蛋白质目标（g）' },
  { key: 'carbG', label: '碳水目标（g）' },
  { key: 'fatG', label: '脂肪目标（g）' },
  { key: 'waterMl', label: '饮水目标（ml）' },
] as const;

export default function IntakeScreen() {
  const { date, mode } = useLocalSearchParams();
  const now = new Date();
  const today = toLocalDateKey(now);
  const selectedDate = typeof date === 'string' && date <= today ? parseLocalDateKey(date) : null;
  const isGoals = mode === 'goals';
  const day = isGoals || !selectedDate ? today : toLocalDateKey(selectedDate);
  const intake = useDailyIntake(day);
  const done = () => router.canGoBack() ? router.back() : router.replace('/');

  return (
    <FeatureScreen
      title={isGoals ? '每日目标' : '饮水记录'}
      description={isGoals ? '留空可取消对应目标。过往日期继续使用当日已保存的目标。' : formatLocalDateLabel(selectedDate ?? now)}
      leading={
        <Pressable
          accessibilityLabel="返回"
          accessibilityRole="button"
          className="min-h-[44px] w-11 items-center justify-center rounded-control bg-primarySoft"
          onPress={done}
        >
          <ArrowLeft color={colors.primary} size={21} />
        </Pressable>
      }
    >
      {intake.data ? (
        isGoals
          ? <GoalForm key={day} goals={intake.data.goals} onDone={done} />
          : <WaterForm key={day} day={day} intake={intake.data} />
      ) : <IntakeStatus error={intake.error} onRetry={intake.reload} />}
    </FeatureScreen>
  );
}

function Field({ label, value, onChange, integer = false }: {
  label: string;
  value: string;
  onChange: (text: string) => void;
  integer?: boolean;
}) {
  return (
    <View className="gap-2">
      <Text className="text-sm font-semibold text-text">{label}</Text>
      <TextInput
        accessibilityLabel={label}
        className="min-h-[48px] rounded-control border border-border bg-background px-3 text-base text-text"
        keyboardType={integer ? 'number-pad' : 'decimal-pad'}
        maxLength={12}
        onChangeText={onChange}
        value={value}
      />
    </View>
  );
}

function Action({ children, onPress, disabled = false, secondary = false }: {
  children: ReactNode;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      className={`min-h-[46px] items-center justify-center rounded-control px-3 ${secondary ? 'bg-primarySoft' : 'bg-primary'}${disabled ? ' opacity-50' : ''}`}
      disabled={disabled}
      onPress={onPress}
    >
      <Text className={`font-semibold ${secondary ? 'text-primary' : 'text-white'}`}>{children}</Text>
    </Pressable>
  );
}

function FormMessage({ error }: { error: string | null }) {
  return error ? <Text accessibilityRole="alert" className="text-sm text-[#993E35]">{error}</Text> : null;
}

function useIntakeWrite() {
  const locked = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function write(operation: () => Promise<unknown>, onDone: () => void) {
    if (locked.current) return;
    locked.current = true;
    setSaving(true);
    setError(null);
    try {
      await operation();
      notifyIntakeChanged();
      onDone();
    } catch {
      setError('保存失败，请重试。');
    } finally {
      locked.current = false;
      setSaving(false);
    }
  }

  return { saving, error, setError, write };
}

function GoalForm({ goals, onDone }: { goals: NutritionGoals; onDone: () => void }) {
  const [draft, setDraft] = useState(() => {
    const value = (key: keyof NutritionGoals) => goals[key] === null ? '' : formatDecimalInput(goals[key]);
    return {
      kcal: value('kcal'),
      proteinG: value('proteinG'),
      carbG: value('carbG'),
      fatG: value('fatG'),
      waterMl: value('waterMl'),
    };
  });
  const submission = useIntakeWrite();

  function save() {
    const parsed = { ...goals };
    try {
      for (const { key, label } of goalFields) {
        const amount = draft[key].trim() ? parseDecimalInput(draft[key]) : null;
        if (draft[key].trim() && amount === null) throw new Error(`请输入有效的${label}。`);
        parsed[key] = amount;
      }
      validateGoals(parsed);
    } catch (error) {
      submission.setError(error instanceof Error ? error.message : '请检查目标数值。');
      return;
    }
    void submission.write(() => nutritionRepository.saveGoals(toLocalDateKey(new Date()), parsed), onDone);
  }

  return (
    <View className="gap-4 rounded-card border border-border bg-surface p-4">
      {goalFields.map(({ key, label }) => (
        <Field
          key={key}
          integer={key === 'waterMl'}
          label={label}
          value={draft[key]}
          onChange={(value) => {
            setDraft((current) => ({ ...current, [key]: value }));
            submission.setError(null);
          }}
        />
      ))}
      <FormMessage error={submission.error} />
      <Action disabled={submission.saving} onPress={save}>保存目标</Action>
    </View>
  );
}

function WaterForm({ day, intake }: { day: string; intake: DailyIntake }) {
  const [draft, setDraft] = useState('');
  const [editingId, setEditingId] = useState<string>();
  const [deletingId, setDeletingId] = useState<string>();
  const submission = useIntakeWrite();

  function reset() {
    setDraft('');
    setEditingId(undefined);
    setDeletingId(undefined);
    submission.setError(null);
  }

  function edit(record: WaterRecord) {
    reset();
    setEditingId(record.id);
    setDraft(String(record.volumeMl));
  }

  function save() {
    const amount = parseDecimalInput(draft);
    try {
      validateWaterVolume(amount ?? 0);
    } catch (error) {
      submission.setError(error instanceof Error ? error.message : '请检查饮水量。');
      return;
    }
    if (amount === null) return;
    void submission.write(() => nutritionRepository.saveWater({ localDate: day, volumeMl: amount, id: editingId }), reset);
  }

  return (
    <View className="gap-4">
      <View className="gap-3 rounded-card border border-border bg-surface p-4">
        <Text className="text-base font-bold text-text">{editingId ? '修改饮水' : '添加饮水'}</Text>
        <Field
          integer
          label="饮水量（ml）"
          value={draft}
          onChange={(value) => {
            setDraft(value);
            submission.setError(null);
          }}
        />
        {deletingId === undefined && <FormMessage error={submission.error} />}
        <Action disabled={submission.saving} onPress={save}>保存饮水</Action>
        {editingId && <Action disabled={submission.saving} secondary onPress={reset}>取消修改</Action>}
      </View>
      <View className="gap-3 rounded-card border border-border bg-surface p-4">
        <Text className="text-base font-bold text-text">已记录 {formatAmount(intake.waterMl)} ml</Text>
        {intake.water.length === 0 && <Text className="text-sm text-muted">这天还没有饮水记录。</Text>}
        {intake.water.map((record) => (
          <View key={record.id} className="gap-2 border-t border-border pt-2">
            <View className="flex-row items-center gap-2">
              <Text className="flex-1 text-base font-medium text-text">{record.volumeMl} ml</Text>
              <Pressable accessibilityLabel={`修改 ${record.volumeMl} ml 饮水`} accessibilityRole="button" disabled={submission.saving} className="h-11 w-11 items-center justify-center" onPress={() => edit(record)}>
                <Pencil size={18} color={colors.primary} />
              </Pressable>
              <Pressable accessibilityLabel={`删除 ${record.volumeMl} ml 饮水`} accessibilityRole="button" disabled={submission.saving} className="h-11 w-11 items-center justify-center" onPress={() => {
                submission.setError(null);
                setDeletingId(record.id);
              }}>
                <Trash2 size={18} color="#993E35" />
              </Pressable>
            </View>
            {deletingId === record.id && (
              <View className="gap-2">
                <Text className="text-sm text-text">删除这条饮水记录？</Text>
                <FormMessage error={submission.error} />
                <Action disabled={submission.saving} onPress={() => void submission.write(
                  () => nutritionRepository.deleteWater(record.id),
                  () => { if (editingId === record.id) reset(); else setDeletingId(undefined); },
                )}>确认删除</Action>
                <Action disabled={submission.saving} secondary onPress={() => {
                  submission.setError(null);
                  setDeletingId(undefined);
                }}>取消</Action>
              </View>
            )}
          </View>
        ))}
      </View>
    </View>
  );
}
