import { ChevronRight, Plus, Utensils, X } from 'lucide-react-native';
import { useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { formatLocalDateLabel, parseLocalDateKey } from '../../domain/local-date';
import { compactFoodName, formatAmount, mealLabels } from '../../domain/nutrition';
import type { MealRecord, MealType, RegularMealType } from '../../domain/nutrition';
import { colors } from '../../theme/colors';
import { useDailyIntake } from '../nutrition/use-daily-intake';
import { MealAction, MealError, MealLoading, MealPanel, MealTypePicker } from './meal-controls';
import { MealEditor } from './meal-editor';

export type MealRecordsProps = {
  day: string;
  initialMeal?: MealType;
  recordId?: string;
  openAdd?: boolean;
  request?: string;
};

type EditorState = { mealType: MealType; recordId?: string };

export function MealRecords({ day, initialMeal, recordId, openAdd, request }: MealRecordsProps) {
  const defaultMeal = !initialMeal || initialMeal === 'snack' ? 'breakfast' : initialMeal;
  const context = JSON.stringify([day, defaultMeal, recordId, openAdd, request]);
  return (
    <MealDay
      key={context}
      day={day}
      initialMeal={defaultMeal}
      initialEditor={recordId || openAdd ? { mealType: defaultMeal, recordId } : null}
    />
  );
}

function MealDay({ day, initialMeal, initialEditor }: { day: string; initialMeal: RegularMealType; initialEditor: EditorState | null }) {
  const [selected, setSelected] = useState(initialMeal);
  const [editor, setEditor] = useState<EditorState | null>(initialEditor);
  const [saving, setSaving] = useState(false);
  const editorScroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const { data, loading, error, reload } = useDailyIntake(day);
  const records = data?.meals.filter((record) => record.mealType === selected);
  const historicalSnacks = data?.meals.filter((record) => record.mealType === 'snack') ?? [];
  const editing = editor?.recordId ? data?.meals.find((record) => record.id === editor.recordId) : undefined;

  function closeEditor() {
    if (!saving) setEditor(null);
  }

  function openRecord(record: MealRecord) {
    setEditor({ mealType: record.mealType, recordId: record.id });
  }

  return (
    <View className="gap-4">
      <MealPanel>
        <MealTypePicker value={selected} onSelect={setSelected} />
      </MealPanel>
      <MealPanel>
        <View className="flex-row items-center gap-2">
          <Utensils size={18} color={colors.primary} />
          <Text accessibilityRole="header" className="text-lg font-bold text-text">{mealLabels[selected]}</Text>
        </View>
        {!data && loading && <MealLoading label="正在读取饮食记录…" />}
        {error && (
          <View className="gap-2">
            <MealError message={error} />
            <MealAction label="重新加载饮食记录" tone="secondary" onPress={reload} />
          </View>
        )}
        {records?.length === 0 && <Text className="text-sm leading-6 text-muted">这个餐次暂无食物。</Text>}
        {records?.map((record) => <MealRecordRow key={record.id} record={record} onOpen={() => openRecord(record)} />)}
        <MealAction label={`添加${mealLabels[selected]}`} icon={Plus} onPress={() => setEditor({ mealType: selected })} disabled={!data} />
      </MealPanel>
      {historicalSnacks.length > 0 && (
        <MealPanel>
          <Text accessibilityRole="header" className="text-lg font-bold text-text">{mealLabels.snack}</Text>
          {historicalSnacks.map((record) => <MealRecordRow key={record.id} record={record} onOpen={() => openRecord(record)} />)}
        </MealPanel>
      )}
      {editor && (
        <Modal animationType="slide" onRequestClose={closeEditor}>
          <SafeAreaView edges={['top', 'bottom', 'left', 'right']} className="flex-1 bg-background">
            <View className="mx-auto w-full max-w-[560px] flex-row items-center justify-between gap-3 px-5 pt-3">
              <View className="flex-1 gap-1">
                <Text accessibilityRole="header" className="text-2xl font-bold text-text">{editor.recordId ? '饮食记录详情' : '添加饮食'}</Text>
                <Text className="text-xs text-muted">{formatLocalDateLabel(parseLocalDateKey(day) ?? new Date())}</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="关闭饮食记录"
                accessibilityState={{ disabled: saving }}
                disabled={saving}
                onPress={closeEditor}
                className="h-12 w-12 items-center justify-center rounded-control bg-surface"
              >
                <X size={22} color={colors.text} />
              </Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" ref={editorScroll}>
              <View className="mx-auto w-full max-w-[560px] gap-3 px-5 py-5">
                {!editor.recordId || editing ? (
                  <MealEditor
                    day={day}
                    mealType={editing?.mealType ?? editor.mealType}
                    record={editing}
                    onSaved={(mealType) => {
                      if (mealType !== 'snack') setSelected(mealType);
                      setEditor(null);
                    }}
                    onDeleted={() => setEditor(null)}
                    onSavingChange={setSaving}
                    onViewChange={() => editorScroll.current?.scrollTo({ y: 0, animated: false })}
                  />
                ) : loading ? (
                  <MealLoading label="正在读取记录…" />
                ) : error ? (
                  <>
                    <MealError message={error} />
                    <MealAction label="重新加载饮食记录" tone="secondary" onPress={reload} />
                  </>
                ) : (
                  <MealError message="找不到这条饮食记录。" />
                )}
              </View>
            </ScrollView>
          </SafeAreaView>
        </Modal>
      )}
    </View>
  );
}

function MealRecordRow({ record, onOpen }: { record: MealRecord; onOpen: () => void }) {
  const name = compactFoodName(record.foodName);
  const weight = formatAmount(record.portionG);
  const energy = formatAmount(record.nutrition.kcal);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`查看${name}，${weight}克，${energy}千卡`}
      onPress={onOpen}
      className="min-h-[54px] flex-row items-center gap-2 rounded-control bg-background px-3 py-2"
    >
      <View className="flex-1 gap-0.5">
        <Text className="font-semibold text-text">{name}</Text>
        <Text className="text-xs text-muted">{weight} g</Text>
      </View>
      <Text className="shrink text-right text-sm font-semibold text-text">{energy} kcal</Text>
      <ChevronRight size={17} color={colors.muted} />
    </Pressable>
  );
}
