import { parseDecimalInput } from './nutrition.ts';

export const bodyMetrics = [
  { value: 'weightKg', label: '体重', unit: 'kg', color: '#4A678D', max: 500 },
  { value: 'chestCm', label: '胸围', unit: 'cm', color: '#2B7775', max: 500 },
  { value: 'armCm', label: '臂围', unit: 'cm', color: '#9A6A28', max: 200 },
  { value: 'waistCm', label: '腰围', unit: 'cm', color: '#9B5573', max: 500 },
] as const;

export type BodyMetric = (typeof bodyMetrics)[number]['value'];
export type BodyMeasurements = Record<BodyMetric, number | null>;
export type BodyRecord = BodyMeasurements & { id: string; day: string };
export type BodyFields = Record<BodyMetric, string>;

export const emptyBodyMeasurements: BodyMeasurements = {
  weightKg: null, chestCm: null, armCm: null, waistCm: null,
};
export const emptyBodyFields: BodyFields = { weightKg: '', chestCm: '', armCm: '', waistCm: '' };

export function hasBodyMeasurements(values: BodyMeasurements): boolean {
  return bodyMetrics.some(({ value }) => values[value] !== null);
}

export function validateBodyMeasurements(values: BodyMeasurements) {
  for (const { value, label, unit, max } of bodyMetrics) {
    const amount = values[value];
    if (amount !== null && (!Number.isFinite(amount) || amount <= 0 || amount > max)) {
      throw new Error(`${label}须大于 0 且不超过 ${max} ${unit}。`);
    }
  }
}

export function parseBodyFields(fields: BodyFields): BodyMeasurements {
  const values = { ...emptyBodyMeasurements };
  for (const { value, label } of bodyMetrics) {
    if (!fields[value].trim()) continue;
    const amount = parseDecimalInput(fields[value]);
    if (amount === null) throw new Error(`请输入有效的${label}。`);
    values[value] = amount;
  }
  validateBodyMeasurements(values);
  return values;
}
