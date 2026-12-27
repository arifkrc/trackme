import React, { useCallback, useEffect, useRef } from 'react';
import { StyleSheet } from 'react-native';
import Reanimated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { registerThemeTransitionRunner } from '@/utils/themeTransition';

/**
 * Global 120Hz UI-thread crossfade veil for Light <-> Dark theme toggles:
 * 1) 0–80ms: Gently tints the screen with the outgoing theme background (0 -> 0.88)
 * 2) ~80ms: Commits the theme swap on ONLY the active tab (<16ms behind the soft veil)
 * 3) 95–305ms: Dissolves smoothly (0.88 -> 0) to reveal the new theme with zero harsh snap
 */
export const ThemeTransitionOverlay = React.memo(function ThemeTransitionOverlay() {
  const opacity = useSharedValue(0);
  const veilColor = useSharedValue('#F5F7FA');
  const pendingSwapRef = useRef<(() => void) | null>(null);
  const inFlightRef = useRef(false);

  const markDone = useCallback(() => {
    inFlightRef.current = false;
  }, []);

  const revealAfterSwap = useCallback(() => {
    const swap = pendingSwapRef.current;
    pendingSwapRef.current = null;
    if (swap) {
      swap();
    }
    // Wait one native commit frame so the new theme is painted underneath before lifting the veil
    requestAnimationFrame(() => {
      opacity.set(
        withTiming(
          0,
          {
            duration: 210,
            easing: Easing.out(Easing.cubic),
          },
          () => {
            'worklet';
            runOnJS(markDone)();
          }
        )
      );
    });
  }, [markDone, opacity]);

  useEffect(() => {
    registerThemeTransitionRunner((fromBgColor, onSwap) => {
      // If user taps rapidly mid-transition, swap immediately without queuing stale closures
      if (inFlightRef.current) {
        onSwap();
        return;
      }
      inFlightRef.current = true;
      pendingSwapRef.current = onSwap;
      veilColor.set(fromBgColor);
      opacity.set(
        withTiming(
          0.88,
          {
            duration: 80,
            easing: Easing.out(Easing.quad),
          },
          (finished) => {
            'worklet';
            if (finished) {
              runOnJS(revealAfterSwap)();
            }
          }
        )
      );
    });
    return () => {
      registerThemeTransitionRunner(null);
    };
  }, [opacity, revealAfterSwap, veilColor]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    backgroundColor: veilColor.value,
  }));

  return (
    <Reanimated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, styles.overlay, animatedStyle]}
    />
  );
});

const styles = StyleSheet.create({
  overlay: {
    zIndex: 99999,
    elevation: 99999,
  },
});
