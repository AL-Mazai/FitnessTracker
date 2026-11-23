import { Bean, Droplets, Flame, Wheat } from 'lucide-react-native';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { colors } from '../../theme/colors';
import { HomePanel } from './home-panel';

const nutrients = [
  { label: '蛋白质', unit: 'g', tint: '#BEE9D4', ink: '#27654E', Icon: Bean },
  { label: '碳水', spokenLabel: '碳水化合物', unit: 'g', tint: '#F8DCA5', ink: '#845A16', Icon: Wheat },
  { label: '脂肪', unit: 'g', tint: '#F1CBDB', ink: '#8D3F5C', Icon: Flame },
  { label: '饮水', unit: 'ml', tint: '#CFE2F9', ink: '#305E91', Icon: Droplets },
] as const;

type Nutrient = (typeof nutrients)[number];
type Measure = {
  amount: number;
  target: number | null;
};

const emptyMeasure: Measure = { amount: 0, target: null };
const circumference = 2 * Math.PI * 29;

function NutrientRing({ nutrient, measure }: { nutrient: Nutrient; measure: Measure }) {
  const { label, unit, tint, ink, Icon } = nutrient;
  const { amount, target } = measure;
  const progress = target ? amount / target : null;
  const completion = progress === null ? null : Math.round(progress * 100);
  const targetLabel = target ? `目标 ${target} ${unit}` : '目标未设置';
  const spokenLabel = 'spokenLabel' in nutrient ? nutrient.spokenLabel : label;

  return (
    <View
      accessible
      accessibilityLabel={`${spokenLabel} ${amount} ${unit}，${targetLabel}${completion === null ? '' : `，完成 ${completion}%`}`}
      className="flex-1 items-center gap-2"
      style={styles.nutrient}
    >
      <View className="items-center justify-center" style={styles.ring}>
        <Svg width={64} height={64} viewBox="0 0 64 64" style={StyleSheet.absoluteFill}>
          <Circle cx={32} cy={32} r={29} stroke={tint} strokeWidth={4} fill="none" />
          {progress !== null && progress > 0 && (
            <Circle
              cx={32}
              cy={32}
              r={29}
              stroke={ink}
              strokeWidth={4}
              fill="none"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={circumference * (1 - Math.min(progress, 1))}
              rotation={-90}
              originX={32}
              originY={32}
            />
          )}
        </Svg>
        <Icon size={17} color={ink} strokeWidth={1.8} />
        <Text style={[styles.ringCompletion, { color: ink }]}>{completion === null ? '—' : `${completion}%`}</Text>
      </View>
      <View className="items-center">
        <Text style={styles.nutrientLabel}>{label}</Text>
        <Text style={styles.nutrientAmount}>{amount} {unit}</Text>
        <Text style={styles.goal}>{targetLabel}</Text>
      </View>
    </View>
  );
}

export function NutritionCard() {
  const { width, fontScale } = useWindowDimensions();
  const useTwoColumns = width < 350 || fontScale >= 1.25;
  const rows = useTwoColumns ? [nutrients.slice(0, 2), nutrients.slice(2)] : [nutrients];

  return (
    <HomePanel>
      <View className="gap-4">
        <View className="flex-row items-center gap-3" style={styles.calories}>
          <View className="items-center justify-center" style={styles.caloriesIcon}>
            <Flame size={21} color={colors.primary} strokeWidth={1.8} />
          </View>
          <View className="flex-1">
            <Text style={styles.caloriesLabel}>已记录热量</Text>
            <Text style={styles.caloriesAmount}>
              0 <Text style={styles.caloriesUnit}>kcal</Text>
            </Text>
          </View>
          <Text style={styles.caloriesGoal}>热量目标未设置</Text>
        </View>
        {rows.map((row) => (
          <View className="flex-row justify-between gap-1" key={row[0].label}>
            {row.map((nutrient) => (
              <NutrientRing key={nutrient.label} nutrient={nutrient} measure={emptyMeasure} />
            ))}
          </View>
        ))}
      </View>
    </HomePanel>
  );
}

const styles = StyleSheet.create({
  calories: {
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 11,
    backgroundColor: colors.primarySoft,
    flexWrap: 'wrap',
  },
  caloriesIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  caloriesLabel: { color: colors.muted, fontSize: 12, fontWeight: '500' },
  caloriesAmount: { color: colors.text, fontSize: 27, fontWeight: '700', fontVariant: ['tabular-nums'] },
  caloriesUnit: { fontSize: 13, fontWeight: '600', color: colors.muted },
  caloriesGoal: { color: colors.muted, fontSize: 12, flexShrink: 1 },
  nutrient: { minWidth: 0 },
  ring: { width: 64, height: 64 },
  ringCompletion: { fontSize: 10, fontWeight: '700', fontVariant: ['tabular-nums'] },
  nutrientLabel: { color: colors.text, fontSize: 13, fontWeight: '600', textAlign: 'center' },
  nutrientAmount: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  goal: { color: colors.muted, fontSize: 10, textAlign: 'center', marginTop: 2 },
});
