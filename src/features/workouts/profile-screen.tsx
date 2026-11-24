import { router } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text } from 'react-native';

import { FeatureScreen } from '../../components/feature-screen';
import { workoutRepository } from '../../database/workout-repository';
import { toLocalDateKey } from '../../domain/local-date';
import { formatDecimalInput, parseDecimalInput } from '../../domain/nutrition';
import { validateWorkoutProfile } from '../../domain/workout';
import type { WorkoutProfile } from '../../domain/workout';
import { colors } from '../../theme/colors';
import { notifyWorkoutsChanged } from './use-daily-workouts';
import { WorkoutAction, WorkoutChoice, WorkoutError, WorkoutField, WorkoutLoading, WorkoutPanel } from './workout-controls';

const sexOptions = [
  { value: 'unset', label: '不填写' }, { value: 'male', label: '男性' }, { value: 'female', label: '女性' },
] as const;

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace({ pathname: '/record', params: { entry: 'workout' } });
}

export default function ProfileScreen() {
  const [result, setResult] = useState<{ data: WorkoutProfile | null; error: boolean } | null>(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    void workoutRepository.getProfile().then(
      (data) => { if (active) setResult({ data, error: false }); },
      () => { if (active) setResult({ data: null, error: true }); },
    );
    return () => { active = false; };
  }, [retry]);
  return (
    <FeatureScreen title="身体资料与体重" description="体重用于估算训练消耗。填写完整资料后可估算全天消耗。"
      leading={
        <Pressable accessibilityRole="button" accessibilityLabel="返回" className="h-11 w-11 items-center justify-center rounded-control bg-primarySoft" onPress={goBack}>
          <ArrowLeft color={colors.primary} size={21} />
        </Pressable>
      }
    >
      {result?.data ? <ProfileForm profile={result.data} /> : result?.error ? (
        <WorkoutPanel>
          <WorkoutError message="身体资料暂时无法读取。" />
          <WorkoutAction label="重试" onPress={() => { setResult(null); setRetry((value) => value + 1); }} />
        </WorkoutPanel>
      ) : <WorkoutLoading label="正在读取资料…" />}
    </FeatureScreen>
  );
}

function ProfileForm({ profile }: { profile: WorkoutProfile }) {
  const [birthDate, setBirthDate] = useState(profile.birthDate ?? '');
  const [height, setHeight] = useState(profile.heightCm === null ? '' : formatDecimalInput(profile.heightCm));
  const [weight, setWeight] = useState('');
  const [sex, setSex] = useState<NonNullable<WorkoutProfile['bmrSex']> | 'unset'>(profile.bmrSex ?? 'unset');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const locked = useRef(false);

  async function save() {
    if (locked.current) return;
    const heightCm = parseDecimalInput(height);
    const weightKg = parseDecimalInput(weight);
    const draft = { birthDate: birthDate.trim() || null, heightCm, weightKg, bmrSex: sex === 'unset' ? null : sex };
    try {
      if ((height.trim() && heightCm === null) || (weight.trim() && weightKg === null)) throw new Error('请输入有效的身高和体重。');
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
    <WorkoutPanel>
      <Text className="text-sm text-muted">
        {profile.weightKg === null ? '尚未记录体重。' : `最近记录 ${formatDecimalInput(profile.weightKg)} kg。留空可沿用这次记录。`}
      </Text>
      <WorkoutField label="记录今天体重（kg，可选）" value={weight} onChange={setWeight} maxLength={12} keyboardType="decimal-pad" disabled={pending} />
      <WorkoutField label="出生日期（YYYY-MM-DD，可选）" value={birthDate} onChange={setBirthDate} maxLength={10} placeholder="1990-01-01" disabled={pending} />
      <WorkoutField label="身高（cm，可选）" value={height} onChange={setHeight} maxLength={12} keyboardType="decimal-pad" disabled={pending} />
      <Text className="text-sm font-medium text-text">基础代谢公式使用的性别参数</Text>
      <WorkoutChoice label="性别参数" values={sexOptions} selected={sex} onSelect={setSex} disabled={pending} />
      <WorkoutError message={error} />
      <WorkoutAction label="保存资料" onPress={() => void save()} disabled={pending} />
    </WorkoutPanel>
  );
}
