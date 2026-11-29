import { useEffect, useRef, useState } from 'react';
import type { ComponentRef, Ref } from 'react';
import { ChevronRight, ClipboardList, Dumbbell, Plus, X } from 'lucide-react-native';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { workoutRepository } from '../../database/workout-repository';
import { formatLocalDateLabel, parseLocalDateKey } from '../../domain/local-date';
import { formatAmount } from '../../domain/nutrition';
import { workoutSessionLabel, workoutTimeFields } from '../../domain/workout';
import type { WorkoutPlan } from '../../domain/workout-plan';
import { colors } from '../../theme/colors';
import { useDailyWorkouts } from './use-daily-workouts';
import { WorkoutAction, WorkoutError, WorkoutLoading, WorkoutPanel } from './workout-controls';
import { WorkoutEditor } from './workout-editor';
import { WorkoutPlans } from './workout-plans';

type Props = {
  day: string;
  recordId?: string;
  openAdd?: boolean;
  request?: string;
  onDayChange: (day: string) => void;
  onProfile: () => void;
};

export function WorkoutRecords(props: Props) {
  return <WorkoutDay key={JSON.stringify([props.day, props.recordId, props.openAdd, props.request])} {...props} />;
}

function WorkoutDay({ day, recordId, openAdd, onDayChange, onProfile }: Props) {
  const { data, error, reload } = useDailyWorkouts(day);
  const [editor, setEditor] = useState<
    { mode: 'select' | 'manage' } | { mode: 'new'; plan?: WorkoutPlan } | { mode: 'session'; id: string } | null
  >(recordId ? { mode: 'session', id: recordId } : openAdd ? { mode: 'select' } : null);
  const [showHistory, setShowHistory] = useState(false);
  const [saving, setSaving] = useState(false);
  const editorScroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const session = editor?.mode === 'session' ? data?.sessions.find(({ id }) => id === editor.id) : undefined;
  const close = () => { if (!saving) setEditor(null); };
  const toTop = () => editorScroll.current?.scrollTo({ y: 0, animated: false });
  const title = editor?.mode === 'select' ? '选择训练计划' : editor?.mode === 'manage' ? '训练计划' :
    editor?.mode === 'new' ? '新训练' : '训练详情';

  return (
    <View className="gap-4">
      <WorkoutPanel>
        <View className="flex-row items-center gap-2">
          <Dumbbell color={colors.primary} size={19} />
          <Text accessibilityRole="header" className="flex-1 text-lg font-bold text-text">训练记录</Text>
        </View>
        {!data && (error
          ? <><WorkoutError message={error} /><WorkoutAction label="重试" onPress={reload} tone="secondary" /></>
          : <WorkoutLoading label="正在读取训练记录…" />)}
        {data?.sessions.length === 0 && <Text className="text-sm text-muted">这天还没有训练记录。</Text>}
        {data?.sessions.map((workout) => {
          const clock = workout.estimate.version === 1 ? workoutTimeFields(workout) : null;
          const label = workoutSessionLabel(workout);
          const duration = `${formatAmount(workout.durationS / 60)} 分钟`;
          return (
            <Pressable key={workout.id} accessibilityRole="button"
              accessibilityLabel={`查看${label}，${clock?.start ?? duration}，${workout.exercises.map(({ name }) => name).join('、')}`}
              className="min-h-[60px] flex-row items-center gap-2 rounded-control bg-background px-3 py-2"
              onPress={() => setEditor({ mode: 'session', id: workout.id })}
            >
              <View className="flex-1 gap-1">
                <Text className="font-semibold text-text">{label} · {clock ? `${clock.start}–${clock.end}` : duration}</Text>
                <Text className="text-xs text-muted">{clock && `${duration} · `}{workout.exercises.map(({ name }) => name).join('、')}</Text>
                <Text className="text-xs text-muted">运动消耗估算 {workout.estimate.grossKcal === null ? '待补体重' : `约 ${Math.round(workout.estimate.grossKcal)} kcal`}</Text>
              </View>
              <ChevronRight size={18} color={colors.muted} />
            </Pressable>
          );
        })}
        <WorkoutAction label="添加训练" icon={Plus} disabled={!data} onPress={() => setEditor({ mode: 'select' })} />
        <WorkoutAction label="管理训练计划" icon={ClipboardList} tone="secondary" onPress={() => setEditor({ mode: 'manage' })} />
        <WorkoutAction label="训练历史" tone="secondary" onPress={() => setShowHistory(true)} />
        <WorkoutAction label="身体资料" tone="secondary" onPress={onProfile} />
      </WorkoutPanel>
      {showHistory && <WorkoutHistory onClose={() => setShowHistory(false)} onDayChange={(date) => {
        setShowHistory(false);
        onDayChange(date);
      }} />}
      {editor && (
        <WorkoutModal title={title} onClose={close} disabled={saving} scrollRef={editorScroll}>
          {editor.mode === 'select' || editor.mode === 'manage'
            ? <WorkoutPlans onBusy={setSaving} onViewChange={toTop}
                onSelect={editor.mode === 'select' ? (plan) => { setEditor({ mode: 'new', plan }); toTop(); } : undefined}
                onManual={editor.mode === 'select' ? () => { setEditor({ mode: 'new' }); toTop(); } : undefined} />
            : editor.mode === 'new' || session
              ? <WorkoutEditor day={day} session={session} plan={editor.mode === 'new' ? editor.plan : undefined}
                  onClose={editor.mode === 'new' ? () => { setEditor({ mode: 'select' }); toTop(); } : close}
                  onFinish={() => setEditor(null)} onBusy={setSaving} onPickerOpen={toTop} />
            : data
              ? <WorkoutError message="这一天没有找到这条训练。" />
              : error
                ? <><WorkoutError message={error} /><WorkoutAction label="重试" onPress={reload} tone="secondary" /></>
                : <WorkoutLoading label="正在读取训练…" />}
        </WorkoutModal>
      )}
    </View>
  );
}

function WorkoutHistory({ onClose, onDayChange }: { onClose: () => void; onDayChange: (day: string) => void }) {
  const [dates, setDates] = useState<string[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void workoutRepository.listWorkoutDates().then(
      (days) => { if (active) { setDates(days); setFailed(false); } },
      () => { if (active) setFailed(true); },
    );
    return () => { active = false; };
  }, [attempt]);
  return (
    <WorkoutModal title="训练历史" onClose={onClose}>
      {failed && <><WorkoutError message="训练历史暂时无法读取。" /><WorkoutAction label="重试" onPress={() => setAttempt((value) => value + 1)} /></>}
      {!failed && !dates && <WorkoutLoading label="正在读取训练日期…" />}
      {dates?.length === 0 && <Text className="text-sm text-muted">保存训练后，日期会出现在这里。</Text>}
      {dates?.map((day) => {
        const date = parseLocalDateKey(day);
        return <WorkoutAction key={day} label={date ? formatLocalDateLabel(date) : day} tone="secondary" onPress={() => onDayChange(day)} />;
      })}
    </WorkoutModal>
  );
}

function WorkoutModal({ title, onClose, disabled, children, scrollRef }: {
  title: string; onClose: () => void; disabled?: boolean; children: React.ReactNode; scrollRef?: Ref<ComponentRef<typeof ScrollView>>;
}) {
  return (
    <Modal animationType="slide" onRequestClose={onClose}>
      <SafeAreaView edges={['top', 'bottom', 'left', 'right']} className="flex-1 bg-background">
        <View className="mx-auto w-full max-w-[560px] flex-row items-center justify-between gap-3 px-5 pt-3">
          <Text accessibilityRole="header" className="flex-1 text-2xl font-bold text-text">{title}</Text>
          <Pressable accessibilityLabel="关闭训练窗口" accessibilityRole="button" className="h-12 w-12 items-center justify-center rounded-control bg-surface" disabled={disabled} onPress={onClose}>
            <X size={22} color={colors.text} />
          </Pressable>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" ref={scrollRef}>
          <View className="mx-auto w-full max-w-[560px] gap-4 px-5 py-5">{children}</View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
