import type { Nutrition } from '../domain/nutrition.ts';

type BuiltinFood = {
  id: string;
  name: string;
  per100g: Nutrition;
  sourceRef: string;
};

function food(fdcId: number, name: string, per100g: Nutrition & { fiberG: number }): BuiltinFood {
  return {
    id: `usda-sr-${fdcId}`,
    name,
    per100g,
    sourceRef: `https://fdc.nal.usda.gov/food-details/${fdcId}/nutrients`,
  };
}

// USDA FoodData Central SR Legacy, April 2018. Values describe 100 g of edible food.
export const builtinFoods: readonly BuiltinFood[] = [
  food(173424, '鸡蛋（水煮，去壳）', { kcal: 155, proteinG: 12.58, carbG: 1.12, fatG: 10.61, fiberG: 0 }),
  food(171477, '鸡胸肉（烤熟，去皮去骨）', { kcal: 165, proteinG: 31.02, carbG: 0, fatG: 3.57, fiberG: 0 }),
  food(172388, '鸡腿肉（烤熟，去皮去骨）', { kcal: 179, proteinG: 24.76, carbG: 0, fatG: 8.15, fiberG: 0 }),
  food(170641, '牛肉（烤熟，去脂里脊）', { kcal: 198, proteinG: 30.7, carbG: 0, fatG: 8.32, fiberG: 0 }),
  food(168250, '猪肉（烤熟，去脂里脊）', { kcal: 143, proteinG: 26.17, carbG: 0, fatG: 3.51, fiberG: 0 }),
  food(169757, '米饭（白米，煮熟，无盐）', { kcal: 130, proteinG: 2.69, carbG: 28.17, fatG: 0.28, fiberG: 0.4 }),
  food(168928, '面条（小麦意面，煮熟，无盐）', { kcal: 158, proteinG: 5.8, carbG: 30.86, fatG: 0.93, fiberG: 1.8 }),
  food(174924, '白面包（成品，未烘烤）', { kcal: 266, proteinG: 8.85, carbG: 49.42, fatG: 3.33, fiberG: 2.7 }),
  food(172217, '全脂牛奶（脂肪 3.25%）', { kcal: 61, proteinG: 3.15, carbG: 4.78, fatG: 3.27, fiberG: 0 }),
  food(173944, '香蕉（生，去皮）', { kcal: 89, proteinG: 1.09, carbG: 22.84, fatG: 0.33, fiberG: 2.6 }),
  food(171688, '苹果（生，带皮去核）', { kcal: 52, proteinG: 0.26, carbG: 13.81, fatG: 0.17, fiberG: 2.4 }),
  food(169967, '西兰花（水煮沥干，无盐）', { kcal: 35, proteinG: 2.38, carbG: 7.18, fatG: 0.41, fiberG: 3.3 }),
  food(170440, '土豆（去皮水煮，无盐）', { kcal: 86, proteinG: 1.71, carbG: 20.01, fatG: 0.1, fiberG: 1.8 }),
  food(168483, '红薯（带皮烤熟，取薯肉）', { kcal: 90, proteinG: 2.01, carbG: 20.71, fatG: 0.15, fiberG: 3.3 }),
];
