import { Pencil, Search, Trash2 } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Keyboard, Text, View } from 'react-native';

import { nutritionRepository } from '../../database/nutrition-repository';
import { calculateNutrition, formatAmount, formatDecimalInput, mealLabels, parseDecimalInput, validatePortion } from '../../domain/nutrition';
import type { Food, MealRecord, MealType } from '../../domain/nutrition';
import { notifyIntakeChanged } from '../nutrition/use-daily-intake';
import { FoodPicker } from './food-picker';
import { MealAction, MealError, MealInput, MealPanel, MealTypePicker, NutritionFacts } from './meal-controls';

type MealEditorProps = {
  day: string;
  mealType: MealType;
  record?: MealRecord;
  onSaved: (mealType: MealType) => void;
  onDeleted: () => void;
  onSavingChange: (saving: boolean) => void;
  onViewChange: () => void;
};

export function MealEditor({ day, mealType, record, onSaved, onDeleted, onSavingChange, onViewChange }: MealEditorProps) {
  const [selectedMeal, setSelectedMeal] = useState(mealType);
  const [selectedFood, setSelectedFood] = useState<Food | null>(null);
  const [portionText, setPortionText] = useState(record ? formatDecimalInput(record.portionG) : '');
  const [mode, setMode] = useState<'detail' | 'edit' | 'foods'>(record ? 'detail' : 'foods');
  const [pending, setPending] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);
  const name = selectedFood?.name ?? record?.foodName;
  const per100g = selectedFood?.per100g ?? record?.per100g;
  const portion = parseDecimalInput(portionText);
  const portionError = getPortionError(portion);
  const preview = per100g && portion !== null && !portionError ? calculateNutrition(per100g, portion) : null;

  function showMode(nextMode: typeof mode) {
    onViewChange();
    setMode(nextMode);
  }

  async function runWrite(action: () => Promise<unknown>, failureMessage: string, onSuccess: () => void) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    onSavingChange(true);
    setError(null);
    let complete = false;
    try {
      await action();
      complete = true;
    } catch {
      setError(failureMessage);
    } finally {
      setPending(false);
      onSavingChange(false);
      busy.current = false;
    }
    if (complete) {
      notifyIntakeChanged();
      onSuccess();
    }
  }

  function saveMeal() {
    if (!name) {
      setError('请先选择食物。');
      return;
    }
    if (portion === null || portionError) {
      setError(portionError);
      return;
    }
    Keyboard.dismiss();
    void runWrite(
      () => nutritionRepository.saveMeal({
        id: record?.id,
        localDate: day,
        mealType: selectedMeal,
        portionG: portion,
        foodId: selectedFood?.id,
      }),
      '饮食记录保存失败，请重试。',
      () => onSaved(selectedMeal),
    );
  }

  function deleteMeal() {
    if (!record) return;
    void runWrite(
      () => nutritionRepository.deleteMeal(record.id),
      '饮食记录删除失败，请重试。',
      onDeleted,
    );
  }

  if (mode === 'foods') {
    return (
      <FoodPicker
        canReturn={name !== undefined}
        onBack={() => showMode('edit')}
        onSelect={(food) => {
          Keyboard.dismiss();
          setSelectedFood(food.id === record?.foodId ? null : food);
          showMode('edit');
          setError(null);
        }}
        onFoodUpdated={(food) => {
          setSelectedFood((previous) => previous?.id === food.id ? food : previous);
        }}
        onSavingChange={onSavingChange}
        onViewChange={onViewChange}
      />
    );
  }

  if (mode === 'detail' && record) {
    return (
      <View className="gap-4">
        <MealPanel>
          <Text accessibilityRole="header" className="text-xl font-bold text-text">{record.foodName}</Text>
          <Text className="text-sm text-muted">{mealLabels[record.mealType]} · {formatAmount(record.portionG)} g</Text>
          <Text className="text-sm font-semibold text-text">实际摄入</Text>
          <NutritionFacts nutrition={record.nutrition} />
          <Text className="text-sm font-semibold text-text">记录时的每 100 g 营养</Text>
          <NutritionFacts nutrition={record.per100g} />
        </MealPanel>
        {confirmDelete ? (
          <MealPanel>
            <Text accessibilityRole="alert" className="text-sm font-semibold text-text">确定删除这条饮食记录？</Text>
            {error && <MealError message={error} />}
            <MealAction label={pending ? '正在删除…' : '确认删除'} tone="danger" onPress={deleteMeal} disabled={pending} />
            <MealAction label="保留记录" tone="secondary" onPress={() => { setConfirmDelete(false); setError(null); }} disabled={pending} />
          </MealPanel>
        ) : (
          <View className="gap-2">
            <MealAction label="编辑记录" icon={Pencil} onPress={() => showMode('edit')} />
            <MealAction label="删除记录" icon={Trash2} tone="danger" onPress={() => setConfirmDelete(true)} />
          </View>
        )}
      </View>
    );
  }

  return (
    <View className="gap-3">
      <MealPanel>
        {selectedMeal === 'snack' && <Text className="text-sm text-muted">历史加餐 · 可沿用原餐次或改到三餐</Text>}
        <MealTypePicker value={selectedMeal} onSelect={setSelectedMeal} disabled={pending} />
        <Text accessibilityRole="header" className="text-xl font-bold text-text">{name}</Text>
        <MealAction label="更换食物" icon={Search} tone="secondary" onPress={() => showMode('foods')} disabled={pending} />
        <MealInput
          label="食用重量（g）"
          value={portionText}
          onChangeText={(value) => { setPortionText(value); setError(null); }}
          placeholder="例如 150 或 62.5"
          maxLength={18}
          numeric
          editable={!pending}
        />
        <Text className="text-sm font-semibold text-text">摄入预览</Text>
        <NutritionFacts nutrition={preview} />
      </MealPanel>
      {error && <MealError message={error} />}
      <MealAction label={pending ? '正在保存…' : '保存饮食记录'} onPress={saveMeal} disabled={pending} />
    </View>
  );
}

function getPortionError(portion: number | null) {
  if (portion === null) return '请输入以克为单位的食用重量。';
  try {
    validatePortion(portion);
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : '请检查食用重量。';
  }
}
