import type { ReactNode } from "react";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type FeatureScreenProps = {
  title: string;
  description?: string;
  leading?: ReactNode;
  children: ReactNode;
};

export function FeatureScreen({ title, description, leading, children }: FeatureScreenProps) {
  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top", "left", "right"]}>
      <ScrollView keyboardShouldPersistTaps="handled">
        <View className="mx-auto w-full max-w-[560px] gap-5 px-5 pb-8 pt-7">
          <View className="gap-2">
            {leading}
            <Text accessibilityRole="header" className="text-[32px] font-bold tracking-tight text-text">
              {title}
            </Text>
            {description && <Text className="text-sm leading-6 text-muted">{description}</Text>}
          </View>
          {children}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
