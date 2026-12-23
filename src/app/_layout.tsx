import React from 'react';
import { View } from 'react-native';
import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular';
import { DMSans_500Medium } from '@expo-google-fonts/dm-sans/500Medium';
import { DMSans_600SemiBold } from '@expo-google-fonts/dm-sans/600SemiBold';
import { DMSans_700Bold } from '@expo-google-fonts/dm-sans/700Bold';
import { DMSans_800ExtraBold } from '@expo-google-fonts/dm-sans/800ExtraBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { OnboardingGuide } from '@/components/OnboardingGuide';
import { AppProvider, useAppStore, useTheme } from '@/store/AppContext';

/**
 * Isolated onboarding overlay so RootNavigator & <Stack> NEVER re-render when
 * habits, completions, goals, or expenses change inside the tabs!
 */
const OnboardingGate = React.memo(function OnboardingGate() {
  const { state, isHydrated, completeOnboarding } = useAppStore();
  if (!isHydrated || state.hasCompletedOnboarding) return null;
  return (
    <OnboardingGuide
      visible
      mode="first-launch"
      initialName={state.userName}
      onComplete={completeOnboarding}
    />
  );
});

const RootNavigator = React.memo(function RootNavigator() {
  const { palette } = useTheme();
  return (
    <>
      <StatusBar style={palette.mode === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
      </Stack>
      <OnboardingGate />
    </>
  );
});

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_600SemiBold,
    DMSans_700Bold,
    DMSans_800ExtraBold,
  });

  // Wait until bundled DM Sans fonts are registered so Android NEVER measures text with Roboto first!
  if (!fontsLoaded && !fontError) {
    return <View style={{ flex: 1, backgroundColor: '#0F1115' }} />;
  }

  return (
    <SafeAreaProvider>
      <AppProvider>
        <RootNavigator />
      </AppProvider>
    </SafeAreaProvider>
  );
}
