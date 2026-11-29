import { router } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Pressable, Text } from 'react-native';

import { FeatureScreen } from '../../components/feature-screen';
import { workoutRepository } from '../../database/workout-repository';
import { bodyMetrics, emptyBodyFields, parseBodyFields } from '../../domain/body';
import { toLocalDateKey } from '../../domain/local-date';
import { formatDecimalInput, parseDecimalInput } from '../../domain/nutrition';
import { validateWorkoutProfile } from '../../domain/workout';
import type { WorkoutProfile } from '../../domain/workout';
import { colors } from '../../theme/colors';
import { useHomeDay } from '../home/home-date-control';
import { BodyHistory } from './body-history';
import { notifyWorkoutsChanged } from './use-daily-workouts';
import { useWorkoutProfile } from './use-workout-profile';
import { WorkoutAction, WorkoutChoice, WorkoutError, WorkoutField, WorkoutLoading, WorkoutPanel } from './workout-controls';

const sexOptions = [
  { value: 'unset', label: '不填写' }, { value: 'male', label: '男性' }, { value: 'female', label: '女性' },
] as const;

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

export default function ProfileScreen() {
  const { today } = useHomeDay();
  const { data, error, reload } = useWorkoutProfile(today);
  const [showHistory, setShowHistory] = useState(false);
  return (
    <FeatureScreen title="身体资料" description="体重用于估算训练消耗。填写完整资料后可估算全天消耗。"
      leading={
        <Pressable accessibilityRole="button" accessibilityLabel="返回" className="h-11 w-11 items-center justify-center rounded-control bg-primarySoft" onPress={goBack}>
          <ArrowLeft color={colors.primary} size={21} />
        </Pressable>
      }
    >
      {data ? <ProfileForm profile={data} /> : error ? (
        <WorkoutPanel>
          <WorkoutError message={error} />
          <WorkoutAction label="重试" onPress={reload} />
        </WorkoutPanel>
      ) : <WorkoutLoading label="正在读取资料…" />}
      {showHistory ? <BodyHistory today={today} /> :
        <WorkoutAction label="查看历史测量" tone="secondary" onPress={() => setShowHistory(true)} />}
    </FeatureScreen>
  );
}

function ProfileForm({ profile }: { profile: WorkoutProfile }) {
  const [birthDate, setBirthDate] = useState(profile.birthDate ?? '');
  const [height, setHeight] = useState(profile.heightCm === null ? '' : formatDecimalInput(profile.heightCm));
  const [measurements, setMeasurements] = useState(emptyBodyFields);
  const [sex, setSex] = useState<NonNullable<WorkoutProfile['bmrSex']> | 'unset'>(profile.bmrSex ?? 'unset');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const locked = useRef(false);

  async function save() {
    if (locked.current) return;
    const heightCm = parseDecimalInput(height);
    let draft: WorkoutProfile;
    try {
      if (height.trim() && heightCm === null) throw new Error('请输入有效的身高。');
      draft = { birthDate: birthDate.trim() || null, heightCm, bmrSex: sex === 'unset' ? null : sex, ...parseBodyFields(measurements) };
      validateWorkoutProfile(draft, toLocalDateKey(new Date()));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '请检查身体资料。');
      return;
    }
    locked.current = true;
    setPending(true);
    setError(null);
    try {
      await workoutRepository.saveProfile(draft);
      notifyWorkoutsChanged();
      goBack();
    } catch {
      setError('资料保存失败，请重试。');
    } finally {
      locked.current = false;
      setPending(false);
    }
  }

  return (
    <>
      <WorkoutPanel>
        <WorkoutField label="出生日期（YYYY-MM-DD，可选）" value={birthDate} onChange={setBirthDate} maxLength={10} placeholder="1990-01-01" disabled={pending} />
        <Text className="text-xs text-muted">首页年龄按出生日期自动更新。</Text>
        <WorkoutField label="身高（cm，可选）" value={height} onChange={setHeight} maxLength={12} keyboardType="decimal-pad" disabled={pending} />
        <Text className="text-sm font-medium text-text">基础代谢公式使用的性别参数</Text>
        <WorkoutChoice label="性别参数" values={sexOptions} selected={sex} onSelect={setSex} disabled={pending} />
      </WorkoutPanel>
      <WorkoutPanel>
        <Text accessibilityRole="header" className="text-base font-bold text-text">今日测量</Text>
        <Text className="text-sm text-muted">填写要记录的项目。留空的项目沿用最近一次记录。</Text>
        {bodyMetrics.map(({ value, label, unit }) => {
          const latest = profile[value];
          return (
            <WorkoutField key={value} label={`${label}（${unit}，可选）`} value={measurements[value]}
              placeholder={latest === null ? undefined : `最近 ${formatDecimalInput(latest)} ${unit}`}
              onChange={(text) => setMeasurements((current) => ({ ...current, [value]: text }))}
              maxLength={12} keyboardType="decimal-pad" disabled={pending} />
          );
        })}
      </WorkoutPanel>
      <WorkoutError message={error} />
      <WorkoutAction label="保存资料" onPress={() => void save()} disabled={pending} />
    </>
  );
}
