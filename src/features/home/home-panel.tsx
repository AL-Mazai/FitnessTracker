import type { PropsWithChildren } from 'react';
import { Text, View } from 'react-native';

export function HomePanel({ children }: PropsWithChildren) {
  return <View className="rounded-card border border-border bg-surface p-4">{children}</View>;
}

export function HomeSection({ title, children }: PropsWithChildren<{ title: string }>) {
  return (
    <View className="gap-3">
      <Text accessibilityRole="header" className="pl-0.5 text-[19px] font-bold text-text">{title}</Text>
      {children}
    </View>
  );
}
