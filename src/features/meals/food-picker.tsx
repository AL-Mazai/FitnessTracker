import { ChevronLeft, ChevronRight, Heart, Pencil, Plus } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { nutritionRepository } from '../../database/nutrition-repository';
import { compactFoodName, formatAmount, formatDecimalInput, formatFiber, parseDecimalInput, validateCustomFood } from '../../domain/nutrition';
import type { Food } from '../../domain/nutrition';
import { colors } from '../../theme/colors';
import { MealAction, MealError, MealInput, MealLoading, MealPanel, nutritionFields } from './meal-controls';

type FoodPickerProps = {
  canReturn: boolean;
  onSelect: (food: Food) => void;
  onFoodUpdated: (food: Food) => void;
  onBack: () => void;
  onSavingChange: (saving: boolean) => void;
  onViewChange: () => void;
};

export function FoodPicker({ canReturn, onSelect, onFoodUpdated, onBack, onSavingChange, onViewChange }: FoodPickerProps) {
  const [query, setQuery] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [version, setVersion] = useState(0);
  const [results, setResults] = useState<{ searchKey: string; foods: Food[]; error?: string } | null>(null);
  const [favoriteError, setFavoriteError] = useState<string | null>(null);
  const [favoritePending, setFavoritePending] = useState(false);
  const favoriteBusy = useRef(false);
  const [customEditor, setCustomEditor] = useState<{ food?: Food } | null>(null);
  const searchKey = JSON.stringify([query.trim(), favoritesOnly, version]);
  const current = results?.searchKey === searchKey ? results : null;

  useEffect(() => {
    let active = true;
    nutritionRepository.searchFoods(query.trim(), favoritesOnly).then(
      (foods) => { if (active) setResults({ searchKey, foods }); },
      () => {
        if (active) setResults({ searchKey, foods: [], error: '暂时无法读取食物库，请重试。' });
      },
    );
    return () => { active = false; };
  }, [favoritesOnly, query, searchKey]);

  function refresh() {
    setVersion((value) => value + 1);
  }

  function showCustomEditor(value: typeof customEditor) {
    onViewChange();
    setCustomEditor(value);
  }

  async function toggleFavorite(food: Food) {
    if (favoriteBusy.current) return;
    favoriteBusy.current = true;
    setFavoritePending(true);
    setFavoriteError(null);
    try {
      await nutritionRepository.setFoodFavorite(food.id, !food.isFavorite);
      refresh();
    } catch {
      setFavoriteError('收藏更新失败，请重试。');
    } finally {
      setFavoritePending(false);
      favoriteBusy.current = false;
    }
  }

  if (customEditor) {
    return (
      <CustomFoodForm
        food={customEditor.food}
        onCancel={() => showCustomEditor(null)}
        onSavingChange={onSavingChange}
        onSaved={(food) => {
          showCustomEditor(null);
          refresh();
          if (customEditor.food) {
            onFoodUpdated(food);
          } else {
            onSelect(food);
          }
        }}
      />
    );
  }

  return (
    <View className="gap-4">
      {canReturn && <MealAction label="返回饮食记录" icon={ChevronLeft} tone="secondary" onPress={onBack} />}
      <MealInput
        label="搜索食物"
        value={query}
        onChangeText={setQuery}
        placeholder="输入名称，例如鸡胸肉"
        maxLength={80}
      />
      <View className="flex-row flex-wrap gap-2">
        <View className="grow">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="只看收藏"
            accessibilityState={{ selected: favoritesOnly }}
            onPress={() => setFavoritesOnly(!favoritesOnly)}
            className={`min-h-[48px] flex-row items-center justify-center gap-2 rounded-control border border-border px-3 py-2 ${favoritesOnly ? 'bg-primarySoft' : 'bg-surface'}`}
          >
            <Heart size={17} color={colors.primary} fill={favoritesOnly ? colors.primary : 'none'} />
            <Text className="shrink text-sm font-semibold text-primary">只看收藏</Text>
          </Pressable>
        </View>
        <View className="grow">
          <MealAction label="添加自定义食物" icon={Plus} tone="secondary" onPress={() => showCustomEditor({})} />
        </View>
      </View>
      {favoriteError && <MealError message={favoriteError} />}
      {!current ? (
        <MealLoading label="正在加载食物…" />
      ) : current.error ? (
        <View className="gap-2">
          <MealError message={current.error} />
          <MealAction label="重新加载食物" tone="secondary" onPress={refresh} />
        </View>
      ) : current.foods.length === 0 ? (
        <MealPanel>
          <Text className="text-sm text-muted">
            {query.trim() ? '未找到匹配的食物' : favoritesOnly ? '暂无收藏，可在全部食物中点亮爱心。' : '食物库暂无可用食物。'}
          </Text>
        </MealPanel>
      ) : (
        <View className="rounded-card border border-border bg-surface px-3">
          {current.foods.map((food, index) => (
            <FoodRow
              key={food.id}
              food={food}
              separated={index > 0}
              favoritePending={favoritePending}
              onSelect={() => onSelect(food)}
              onToggleFavorite={() => void toggleFavorite(food)}
              onEdit={() => showCustomEditor({ food })}
            />
          ))}
        </View>
      )}
    </View>
  );
}

function FoodRow({ food, separated, onSelect, onToggleFavorite, favoritePending, onEdit }: {
  food: Food;
  separated: boolean;
  onSelect: () => void;
  onToggleFavorite: () => void;
  favoritePending: boolean;
  onEdit: () => void;
}) {
  const sourceId = food.sourceRef?.match(/food-details\/(\d+)/)?.[1];
  const source = food.sourceType === 'custom' ? '自定义' : sourceId ? `USDA FDC #${sourceId}` : 'USDA FoodData Central';
  const favoriteAction = food.isFavorite ? '取消收藏' : '收藏';
  const name = compactFoodName(food.name);

  return (
    <View className={`flex-row items-center ${separated ? 'border-t border-border' : ''}`}>
      <Pressable accessibilityRole="button" accessibilityLabel={`选择${name}`} onPress={onSelect} className="min-w-0 flex-1">
        <View className="min-h-[64px] flex-row items-center gap-2 py-2">
          <View className="min-w-0 flex-1 gap-1">
            <Text className="font-semibold text-text">{name}</Text>
            <Text className="text-xs leading-5 text-muted">
              {formatAmount(food.per100g.kcal)} kcal / 100 g · {source}
            </Text>
            <Text className="text-xs text-muted">膳食纤维 {formatFiber(food.per100g.fiberG)} / 100 g</Text>
          </View>
          <View className="w-5 shrink-0 items-center">
            <ChevronRight size={16} color={colors.muted} />
          </View>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${favoriteAction}${name}`}
        accessibilityState={{ disabled: favoritePending, selected: food.isFavorite }}
        disabled={favoritePending}
        onPress={onToggleFavorite}
        className="h-11 w-11 shrink-0 items-center justify-center rounded-control"
      >
        <Heart size={20} color={colors.primary} fill={food.isFavorite ? colors.primary : 'none'} />
      </Pressable>
      {food.sourceType === 'custom' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`编辑食物${name}`}
          onPress={onEdit}
          className="h-11 w-11 shrink-0 items-center justify-center rounded-control"
        >
          <Pencil size={17} color={colors.muted} />
        </Pressable>
      ) : <View className="w-11 shrink-0" />}
    </View>
  );
}

function CustomFoodForm({ food, onSaved, onCancel, onSavingChange }: {
  food?: Food;
  onSaved: (food: Food) => void;
  onCancel: () => void;
  onSavingChange: (saving: boolean) => void;
}) {
  const [name, setName] = useState(food?.name ?? '');
  const [values, setValues] = useState({
    kcal: food ? formatDecimalInput(food.per100g.kcal) : '',
    proteinG: food ? formatDecimalInput(food.per100g.proteinG) : '',
    carbG: food ? formatDecimalInput(food.per100g.carbG) : '',
    fatG: food ? formatDecimalInput(food.per100g.fatG) : '',
    fiberG: food?.per100g.fiberG == null ? '' : formatDecimalInput(food.per100g.fiberG),
  });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  async function save() {
    if (busy.current) return;
    const kcal = parseDecimalInput(values.kcal);
    const proteinG = parseDecimalInput(values.proteinG);
    const carbG = parseDecimalInput(values.carbG);
    const fatG = parseDecimalInput(values.fatG);
    if (kcal === null || proteinG === null || carbG === null || fatG === null) {
      setError('请输入每 100 g 的四项营养数值。没有的项目可填写 0。');
      return;
    }
    const fiberG = parseDecimalInput(values.fiberG);
    if (fiberG === null && values.fiberG.trim()) {
      setError('请输入有效的膳食纤维数值，未知时可留空。');
      return;
    }
    const input = { name, per100g: { kcal, proteinG, carbG, fatG, fiberG } };
    try {
      validateCustomFood(input);
    } catch (validationError) {
      setError(validationError instanceof Error ? validationError.message : '请检查食物名称和营养数值。');
      return;
    }
    busy.current = true;
    setPending(true);
    onSavingChange(true);
    setError(null);
    try {
      const saved = await nutritionRepository.saveCustomFood(input, food?.id);
      onSaved(saved);
    } catch {
      setError('自定义食物保存失败，请重试。');
    } finally {
      setPending(false);
      onSavingChange(false);
      busy.current = false;
    }
  }

  return (
    <MealPanel>
      <Text accessibilityRole="header" className="text-lg font-bold text-text">{food ? '编辑自定义食物' : '添加自定义食物'}</Text>
      <MealInput
        label="食物名称"
        value={name}
        editable={!pending}
        maxLength={80}
        onChangeText={(value) => { setName(value); setError(null); }}
      />
      <Text className="text-sm font-semibold text-text">每 100 g 营养</Text>
      {nutritionFields.map(({ key, label, unit }) => (
        <MealInput
          key={key}
          label={`${label}（${unit}${key === 'fiberG' ? '，可选' : ''}）`}
          value={values[key]}
          editable={!pending}
          numeric
          maxLength={18}
          onChangeText={(value) => {
            setValues((current) => ({ ...current, [key]: value }));
            setError(null);
          }}
        />
      ))}
      {error && <MealError message={error} />}
      <MealAction label={pending ? '正在保存…' : '保存食物'} onPress={() => void save()} disabled={pending} />
      <MealAction label="取消" tone="secondary" onPress={onCancel} disabled={pending} />
    </MealPanel>
  );
}
