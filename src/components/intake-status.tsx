import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { colors } from '../theme/colors';

export function IntakeStatus({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  return (
    <View className="items-center gap-3 rounded-card border border-border bg-surface p-5">
      {error ? (
        <>
          <Text accessibilityRole="alert" className="text-center text-sm text-muted">{error}</Text>
          <Pressable
            accessibilityRole="button"
            className="min-h-[44px] justify-center rounded-control bg-primarySoft px-4"
            onPress={onRetry}
          >
            <Text className="font-semibold text-primary">重试</Text>
          </Pressable>
        </>
      ) : (
        <ActivityIndicator color={colors.primary} accessibilityLabel="正在读取饮食数据" />
      )}
    </View>
  );
}
