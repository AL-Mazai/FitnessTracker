export const mealLabels = {
  breakfast: '早餐',
  lunch: '午餐',
  dinner: '晚餐',
  snack: '历史加餐',
} as const;

export type MealType = keyof typeof mealLabels;
export const mealTypes = ['breakfast', 'lunch', 'dinner'] as const;
export type RegularMealType = (typeof mealTypes)[number];

export function isMealType(value: unknown): value is MealType {
  return typeof value === 'string' && Object.hasOwn(mealLabels, value);
}

export type Nutrition = {
  kcal: number;
  proteinG: number;
  carbG: number;
  fatG: number;
  fiberG: number | null;
};

export type NutritionGoals = {
  [Key in Exclude<keyof Nutrition, 'fiberG'> | 'waterMl']: number | null;
};

export type CustomFoodInput = { name: string; per100g: Nutrition };

export type Food = CustomFoodInput & {
  id: string;
  sourceType: 'builtin' | 'custom';
  sourceRef: string | null;
  isFavorite: boolean;
};

export type MealRecord = {
  id: string;
  localDate: string;
  mealType: MealType;
  foodId: string | null;
  foodName: string;
  per100g: Nutrition;
  portionG: number;
  nutrition: Nutrition;
};

export type WaterRecord = {
  id: string;
  localDate: string;
  volumeMl: number;
};

export type DailyIntake = {
  meals: MealRecord[];
  nutrition: Nutrition;
  water: WaterRecord[];
  waterMl: number;
  goals: NutritionGoals;
};

export const emptyGoals: NutritionGoals = {
  kcal: null,
  proteinG: null,
  carbG: null,
  fatG: null,
  waterMl: null,
};

export function parseDecimalInput(value: string): number | null {
  const input = value.trim().replace(',', '.');
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(input)) return null;
  const amount = Number(input);
  return Number.isFinite(amount) ? amount : null;
}

const amountFormatter = new Intl.NumberFormat('zh-CN', {
  maximumFractionDigits: 2,
  useGrouping: false,
});

export function formatAmount(amount: number): string {
  return amountFormatter.format(amount);
}

export function formatFiber(amount: number | null): string {
  return amount === null ? '未标注' : `${formatAmount(amount)} g`;
}

export function compactFoodName(name: string): string {
  const trimmed = name.trim();
  return trimmed.replace(/(?:\s*(?:（[^（）]*）|\([^()]*\)))+$/u, '').trimEnd() || trimmed;
}

export function formatDecimalInput(amount: number): string {
  const value = String(amount);
  const [coefficient, exponent] = value.split('e-');
  if (exponent === undefined) return value;
  const sign = coefficient.startsWith('-') ? '-' : '';
  const digits = coefficient.replace(/[.-]/g, '');
  return `${sign}0.${'0'.repeat(Number(exponent) - 1)}${digits}`;
}

export function validatePortion(portionG: number): void {
  if (!Number.isFinite(portionG) || portionG <= 0 || portionG > 10000) {
    throw new Error('请输入大于 0 且不超过 10000 g 的食用重量。');
  }
}

export function validateNutrition(nutrition: Nutrition): void {
  if (!Number.isFinite(nutrition.kcal) || nutrition.kcal < 0 || nutrition.kcal > 1000) {
    throw new Error('每 100 g 的热量须在 0 至 1000 kcal 之间。');
  }
  const macros = [nutrition.proteinG, nutrition.carbG, nutrition.fatG];
  if (macros.some((amount) => !Number.isFinite(amount) || amount < 0 || amount > 100)) {
    throw new Error('每 100 g 的蛋白质、碳水和脂肪须分别在 0 至 100 g 之间。');
  }
  if (nutrition.fiberG !== null && (!Number.isFinite(nutrition.fiberG) || nutrition.fiberG < 0 || nutrition.fiberG > 100)) {
    throw new Error('每 100 g 的膳食纤维须在 0 至 100 g 之间，未知时可留空。');
  }
}

export function validateCustomFood(input: CustomFoodInput): void {
  const name = input.name.trim();
  if (name.length === 0 || name.length > 60) throw new Error('请输入 1 至 60 个字符的食物名称。');
  validateNutrition(input.per100g);
}

export function validateWaterVolume(volumeMl: number): void {
  if (!Number.isInteger(volumeMl) || volumeMl < 1 || volumeMl > 10000) {
    throw new Error('请输入 1 至 10000 ml 的整数饮水量。');
  }
}

export function validateGoals(goals: NutritionGoals): void {
  const values = [goals.kcal, goals.proteinG, goals.carbG, goals.fatG];
  if (values.some((value) => value !== null && (!Number.isFinite(value) || value < 0.01 || value > 10000))) {
    throw new Error('热量和营养目标须在 0.01 至 10000 之间。');
  }
  if (goals.waterMl !== null) validateWaterVolume(goals.waterMl);
}

export function calculateNutrition(per100g: Nutrition, portionG: number): Nutrition {
  const factor = portionG / 100;
  return {
    kcal: per100g.kcal * factor,
    proteinG: per100g.proteinG * factor,
    carbG: per100g.carbG * factor,
    fatG: per100g.fatG * factor,
    fiberG: per100g.fiberG === null ? null : per100g.fiberG * factor,
  };
}
