import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  calculateNutrition,
  compactFoodName,
  emptyGoals,
  formatAmount,
  formatDecimalInput,
  formatFiber,
  isMealType,
  parseDecimalInput,
  validateCustomFood,
  validateGoals,
  validatePortion,
  validateWaterVolume,
} from '../src/domain/nutrition.ts';

test('compacts trailing food notes while preserving names and parentheses within a name', () => {
  assert.equal(compactFoodName('全脂牛奶（脂肪 3.25%）'), '全脂牛奶');
  assert.equal(compactFoodName('米饭 (无盐)（熟） '), '米饭');
  assert.equal(compactFoodName('蒸紫薯'), '蒸紫薯');
  assert.equal(compactFoodName('燕麦（原味）酸奶'), '燕麦（原味）酸奶');
  assert.equal(compactFoodName('（自定义）'), '（自定义）');
});

test('scales all nutrition values and only rounds at display time', () => {
  const nutrition = calculateNutrition({ kcal: 165, proteinG: 31.02, carbG: 6, fatG: 3.57, fiberG: 2.6 }, 150.5);
  assert.ok(Math.abs(nutrition.kcal - 248.325) < 1e-10);
  assert.ok(Math.abs(nutrition.proteinG - 46.6851) < 1e-10);
  assert.ok(Math.abs(nutrition.carbG - 9.03) < 1e-10);
  assert.equal(formatAmount(nutrition.fatG), '5.37');
  assert.ok(nutrition.fiberG !== null && Math.abs(nutrition.fiberG - 3.913) < 1e-10);
  assert.equal(formatFiber(nutrition.fiberG), '3.91 g');
  assert.equal(calculateNutrition({ ...nutrition, fiberG: null }, 25).fiberG, null);
  assert.equal(formatFiber(0), '0 g');
  assert.equal(formatFiber(null), '未标注');
});

test('accepts decimal keyboard input and rejects missing or malformed numbers', () => {
  for (const input of ['', '  ', 'NaN', 'Infinity', '1e2', '12g', '2.5.1', '-1']) {
    assert.equal(parseDecimalInput(input), null);
  }
  assert.equal(parseDecimalInput('150,5'), 150.5);
  assert.equal(parseDecimalInput(' .5 '), 0.5);
  assert.equal(parseDecimalInput('0'), 0);
  assert.equal(formatDecimalInput(1.25e-7), '0.000000125');
  assert.equal(parseDecimalInput(formatDecimalInput(1.25e-7)), 1.25e-7);
  assert.throws(() => validatePortion(0));
  assert.throws(() => validatePortion(Number.POSITIVE_INFINITY));
  assert.doesNotThrow(() => validatePortion(0.5));
});

test('validates domain ranges and all four meal keys', () => {
  for (const meal of ['breakfast', 'lunch', 'dinner', 'snack']) assert.ok(isMealType(meal));
  assert.equal(isMealType('toString'), false);
  const food = { name: '燕麦', per100g: { kcal: 380, proteinG: 13, carbG: 68, fatG: 7, fiberG: 10 } };
  assert.doesNotThrow(() => validateCustomFood(food));
  assert.throws(() => validateCustomFood({ ...food, name: ' ' }));
  assert.throws(() => validateCustomFood({ ...food, per100g: { ...food.per100g, proteinG: -1 } }));
  for (const fiberG of [-1, 101, NaN, Infinity]) {
    assert.throws(() => validateCustomFood({ ...food, per100g: { ...food.per100g, fiberG } }), /膳食纤维/);
  }
  assert.throws(() => validateGoals({ ...emptyGoals, kcal: 0 }));
  for (const fiberG of [0, -1, 10001, NaN, Infinity]) {
    assert.throws(() => validateGoals({ ...emptyGoals, fiberG }), /目标须在/);
  }
  assert.doesNotThrow(() => validateGoals({ ...emptyGoals, kcal: 1750.5, fiberG: 25.5, waterMl: 2000 }));
  assert.throws(() => validateWaterVolume(15.5));
});
