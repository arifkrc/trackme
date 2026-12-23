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
import { AppProvider, useAppActions, useAppSelector, useTheme } from '@/store/AppContext';

/**
 * Isolated onboarding overlay using fine-grained useAppSelector:
 * Once onboarding completes, returns false permanently -> 0 re-renders on any habit/finance update!
 */
const OnboardingGate = React.memo(function OnboardingGate() {
  const shouldShow = useAppSelector(
    (snap) => snap.isHydrated && !snap.state.hasCompletedOnboarding
  );
  const userName = useAppSelector((snap) => snap.state.userName);
  const { completeOnboarding } = useAppActions();

  if (!shouldShow) return null;
  return (
    <OnboardingGuide
      visible
      mode="first-launch"
      initialName={userName}
      onComplete={completeOnboarding}
    />
  );
});

const RootNavigator = React.memo(function RootNavigator() {
  const isHydrated = useAppSelector((snap) => snap.isHydrated);
  const { palette } = useTheme();

  // Hold splash backdrop until AsyncStorage hydration finishes -> single clean Frame-1 mount (zero demo flicker!)
  if (!isHydrated) {
    return <View style={{ flex: 1, backgroundColor: '#0F1115' }} />;
  }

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
