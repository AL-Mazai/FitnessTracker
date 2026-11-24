import { router } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { FeatureScreen } from '../../components/feature-screen';
import { workoutRepository } from '../../database/workout-repository';
import { formatDecimalInput, parseDecimalInput } from '../../domain/nutrition';
import type { WorkoutProfile } from '../../domain/workout';
import { colors } from '../../theme/colors';
import { WorkoutAction, WorkoutError, WorkoutField, WorkoutLoading } from './workout-controls';
import { notifyWorkoutsChanged } from './use-daily-workouts';

export default function ProfileScreen() {
  const [profile, setProfile] = useState<WorkoutProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => { void workoutRepository.getProfile().then(setProfile).catch(() => setError('身体资料读取失败，请重试。')); }, []);
  if (!profile) return <FeatureScreen title="身体资料" description="训练热量估算使用这些资料。"><WorkoutLoading label={error ?? '正在读取资料…'} /></FeatureScreen>;
  const updateNumber = (key: 'heightCm' | 'weightKg', value: string) => setProfile((current) => current ? { ...current, [key]: value.trim() ? parseDecimalInput(value) : null } : current);
  return <FeatureScreen title="身体资料" description="资料只保存在本机，用于标注 MET 估算。" leading={<Pressable accessibilityRole="button" accessibilityLabel="返回" className="h-11 w-11 items-center justify-center rounded-control bg-primarySoft" onPress={() => router.back()}><ArrowLeft color={colors.primary} size={21} /></Pressable>}>
    <View className="gap-4 rounded-card border border-border bg-surface p-4"><WorkoutField label="出生日期（YYYY-MM-DD，可选）" value={profile.birthDate ?? ''} onChange={(value) => setProfile({ ...profile, birthDate: value || null })} maxLength={10} placeholder="1990-01-01" /><WorkoutField label="身高（cm，可选）" value={profile.heightCm === null ? '' : formatDecimalInput(profile.heightCm)} onChange={(value) => updateNumber('heightCm', value)} maxLength={8} keyboardType="decimal-pad" /><WorkoutField label="当前体重（kg，可选）" value={profile.weightKg === null ? '' : formatDecimalInput(profile.weightKg)} onChange={(value) => updateNumber('weightKg', value)} maxLength={8} keyboardType="decimal-pad" /><View className="flex-row gap-2"><WorkoutAction label="男性" tone={profile.bmrSex === 'male' ? 'primary' : 'secondary'} onPress={() => setProfile({ ...profile, bmrSex: 'male' })} /><WorkoutAction label="女性" tone={profile.bmrSex === 'female' ? 'primary' : 'secondary'} onPress={() => setProfile({ ...profile, bmrSex: 'female' })} /></View><WorkoutError message={error} /><WorkoutAction label={saving ? '正在保存…' : '保存资料'} disabled={saving} onPress={async () => { setSaving(true); setError(null); try { await workoutRepository.saveProfile(profile); notifyWorkoutsChanged(); router.back(); } catch (cause) { setError(cause instanceof Error ? cause.message : '保存失败，请重试。'); } finally { setSaving(false); } }} /></View>
  </FeatureScreen>;
}
