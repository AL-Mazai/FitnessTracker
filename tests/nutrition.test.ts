import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  calculateNutrition,
  emptyGoals,
  formatAmount,
  formatDecimalInput,
  isMealType,
  parseDecimalInput,
  validateCustomFood,
  validateGoals,
  validatePortion,
  validateWaterVolume,
} from '../src/domain/nutrition.ts';

test('scales all four nutrients and only rounds at display time', () => {
  const nutrition = calculateNutrition({ kcal: 165, proteinG: 31.02, carbG: 0, fatG: 3.57 }, 150.5);
  assert.ok(Math.abs(nutrition.kcal - 248.325) < 1e-10);
  assert.ok(Math.abs(nutrition.proteinG - 46.6851) < 1e-10);
  assert.equal(nutrition.carbG, 0);
  assert.equal(formatAmount(nutrition.fatG), '5.37');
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
  const food = { name: '燕麦', per100g: { kcal: 380, proteinG: 13, carbG: 68, fatG: 7 } };
  assert.doesNotThrow(() => validateCustomFood(food));
  assert.throws(() => validateCustomFood({ ...food, name: ' ' }));
  assert.throws(() => validateCustomFood({ ...food, per100g: { ...food.per100g, proteinG: -1 } }));
  assert.throws(() => validateGoals({ ...emptyGoals, kcal: 0 }));
  assert.doesNotThrow(() => validateGoals({ ...emptyGoals, kcal: 1750.5, waterMl: 2000 }));
  assert.throws(() => validateWaterVolume(15.5));
});
