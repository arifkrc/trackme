import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Platform, StyleSheet, View } from 'react-native';
import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular';
import { DMSans_500Medium } from '@expo-google-fonts/dm-sans/500Medium';
import { DMSans_600SemiBold } from '@expo-google-fonts/dm-sans/600SemiBold';
import { DMSans_700Bold } from '@expo-google-fonts/dm-sans/700Bold';
import { DMSans_800ExtraBold } from '@expo-google-fonts/dm-sans/800ExtraBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { OnboardingGuide } from '@/components/OnboardingGuide';
import { PortalProvider } from '@/components/PortalHost';
import { ThemeTransitionOverlay } from '@/components/ThemeTransitionOverlay';
import { AppProvider, useAppActions, useAppSelector, useTheme } from '@/store/AppContext';

// Keep native me. splash visible until DM Sans fonts + AsyncStorage hydration finish (zero blank Expo flash!)
SplashScreen.preventAutoHideAsync().catch(() => {});

const SPLASH_ICON = require('../../assets/splash-icon.png');
const ZOOM_EASE = Easing.bezier(0.22, 1, 0.36, 1);

/**
 * Seamless zoom-in + fade-out handoff from the native Android/iOS splash screen:
 * Starts with the exact centered me. icon, hides native splash on layout (0-frame seam),
 * then gently zooms through the icon while fading directly into the live app!
 */
const AnimatedSplashOverlay = React.memo(function AnimatedSplashOverlay({
  backgroundColor,
  onDone,
}: {
  backgroundColor: string;
  onDone: () => void;
}) {
  const [iconScale] = useState(() => new Animated.Value(1));
  const [overlayOpacity] = useState(() => new Animated.Value(1));
  const startedRef = useRef(false);

  const runSplashAnim = useCallback(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    SplashScreen.hideAsync().catch(() => {});
    const useNative = Platform.OS !== 'web';

    Animated.sequence([
      Animated.delay(80),
      Animated.timing(iconScale, {
        toValue: 0.93,
        duration: 100,
        easing: Easing.out(Easing.quad),
        useNativeDriver: useNative,
      }),
      Animated.parallel([
        Animated.timing(iconScale, {
          toValue: 2.85,
          duration: 430,
          easing: ZOOM_EASE,
          useNativeDriver: useNative,
        }),
        Animated.sequence([
          Animated.delay(70),
          Animated.timing(overlayOpacity, {
            toValue: 0,
            duration: 360,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: useNative,
          }),
        ]),
      ]),
    ]).start(() => {
      onDone();
    });
  }, [iconScale, overlayOpacity, onDone]);

  useEffect(() => {
    if (Platform.OS === 'web') {
      const t = setTimeout(runSplashAnim, 40);
      return () => clearTimeout(t);
    }
  }, [runSplashAnim]);

  return (
    <Animated.View
      pointerEvents="none"
      onLayout={runSplashAnim}
      style={[
        styles.splashOverlay,
        {
          backgroundColor,
          opacity: overlayOpacity,
        },
      ]}
    >
      <Animated.View style={{ transform: [{ scale: iconScale }] }}>
        <Image source={SPLASH_ICON} style={styles.splashIcon} resizeMode="contain" />
      </Animated.View>
    </Animated.View>
  );
});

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
  const [splashDone, setSplashDone] = useState(false);

  const handleSplashDone = useCallback(() => setSplashDone(true), []);

  // Hold native splash until AsyncStorage hydration finishes -> single clean Frame-1 mount
  if (!isHydrated) {
    return <View style={[styles.flex, { backgroundColor: palette.bg }]} />;
  }

  return (
    <View style={styles.flex}>
      <StatusBar style={palette.mode === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
      </Stack>
      <OnboardingGate />
      <ThemeTransitionOverlay />
      {!splashDone && (
        <AnimatedSplashOverlay
          backgroundColor={palette.bg}
          onDone={handleSplashDone}
        />
      )}
    </View>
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
    return <View style={[styles.flex, { backgroundColor: '#0F1115' }]} />;
  }

  return (
    <GestureHandlerRootView style={styles.flex}>
      <SafeAreaProvider>
        <AppProvider>
          <PortalProvider>
            <RootNavigator />
          </PortalProvider>
        </AppProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  splashOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  splashIcon: {
    width: 160,
    height: 160,
    borderRadius: 38,
  },
});
