import React, { useEffect, useState } from 'react';
import { AppState, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import Reanimated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { AppText as Text } from '@/components/AppText';

interface FlowerSpec {
  id: number;
  glyph: string;
  xPct: number;
  size: number;
  opacity: number;
  delay: number;
  fallDuration: number;
  swayAmp: number;
  swayHalfDur: number;
  rotStart: number;
  rotEnd: number;
}

// 12 sparse, dainty blossoms with staggered starts & slow snow-like descent (9.5s–15.5s)
const FLOWER_SPECS: FlowerSpec[] = [
  { id: 0, glyph: '🌸', xPct: 7, size: 12, opacity: 0.56, delay: 0, fallDuration: 11800, swayAmp: 20, swayHalfDur: 2800, rotStart: -24, rotEnd: 28 },
  { id: 1, glyph: '❀', xPct: 21, size: 11, opacity: 0.44, delay: 1900, fallDuration: 14200, swayAmp: 26, swayHalfDur: 3400, rotStart: 18, rotEnd: -30 },
  { id: 2, glyph: '🌸', xPct: 38, size: 13, opacity: 0.52, delay: 4200, fallDuration: 10800, swayAmp: 18, swayHalfDur: 2500, rotStart: -15, rotEnd: 35 },
  { id: 3, glyph: '✿', xPct: 55, size: 10, opacity: 0.42, delay: 900, fallDuration: 15200, swayAmp: 24, swayHalfDur: 3600, rotStart: 22, rotEnd: -22 },
  { id: 4, glyph: '🌸', xPct: 72, size: 12, opacity: 0.58, delay: 3100, fallDuration: 12400, swayAmp: 22, swayHalfDur: 3000, rotStart: -30, rotEnd: 20 },
  { id: 5, glyph: '❀', xPct: 88, size: 11, opacity: 0.46, delay: 5600, fallDuration: 13600, swayAmp: 19, swayHalfDur: 3100, rotStart: 14, rotEnd: -28 },
  { id: 6, glyph: '🌸', xPct: 14, size: 10, opacity: 0.48, delay: 6800, fallDuration: 14800, swayAmp: 25, swayHalfDur: 3500, rotStart: -20, rotEnd: 26 },
  { id: 7, glyph: '✿', xPct: 46, size: 12, opacity: 0.45, delay: 8100, fallDuration: 11500, swayAmp: 21, swayHalfDur: 2700, rotStart: 26, rotEnd: -18 },
  { id: 8, glyph: '🌸', xPct: 64, size: 14, opacity: 0.50, delay: 2400, fallDuration: 13200, swayAmp: 28, swayHalfDur: 3200, rotStart: -28, rotEnd: 24 },
  { id: 9, glyph: '❀', xPct: 81, size: 10, opacity: 0.40, delay: 7400, fallDuration: 15500, swayAmp: 17, swayHalfDur: 3700, rotStart: 16, rotEnd: -32 },
  { id: 10, glyph: '🌸', xPct: 29, size: 11, opacity: 0.54, delay: 9500, fallDuration: 12800, swayAmp: 23, swayHalfDur: 2900, rotStart: -18, rotEnd: 30 },
  { id: 11, glyph: '✿', xPct: 92, size: 11, opacity: 0.44, delay: 4900, fallDuration: 14000, swayAmp: 16, swayHalfDur: 3300, rotStart: 20, rotEnd: -24 },
];

const DriftingFlower = React.memo(function DriftingFlower({
  spec,
  screenW,
  screenH,
  accentColor,
}: {
  spec: FlowerSpec;
  screenW: number;
  screenH: number;
  accentColor: string;
}) {
  const y = useSharedValue(-28);
  const sway = useSharedValue(0);
  const rot = useSharedValue(spec.rotStart);

  useEffect(() => {
    y.set(
      withDelay(
        spec.delay,
        withRepeat(
          withTiming(screenH + 32, {
            duration: spec.fallDuration,
            easing: Easing.linear,
          }),
          -1,
          false
        )
      )
    );
    sway.set(
      withDelay(
        spec.delay,
        withRepeat(
          withSequence(
            withTiming(spec.swayAmp, {
              duration: spec.swayHalfDur,
              easing: Easing.inOut(Easing.sin),
            }),
            withTiming(-spec.swayAmp, {
              duration: spec.swayHalfDur,
              easing: Easing.inOut(Easing.sin),
            })
          ),
          -1,
          true
        )
      )
    );
    rot.set(
      withDelay(
        spec.delay,
        withRepeat(
          withSequence(
            withTiming(spec.rotEnd, {
              duration: spec.swayHalfDur * 1.15,
              easing: Easing.inOut(Easing.sin),
            }),
            withTiming(spec.rotStart, {
              duration: spec.swayHalfDur * 1.15,
              easing: Easing.inOut(Easing.sin),
            })
          ),
          -1,
          true
        )
      )
    );
  }, [rot, screenH, spec, sway, y]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: y.value },
      { translateX: sway.value },
      { rotate: `${rot.value}deg` },
    ],
  }));

  return (
    <Reanimated.View
      pointerEvents="none"
      style={[
        styles.petal,
        {
          left: (spec.xPct / 100) * screenW,
          opacity: spec.opacity,
        },
        animStyle,
      ]}
    >
      <Text
        style={{
          fontSize: spec.size,
          color: spec.glyph === '🌸' ? undefined : accentColor,
        }}
      >
        {spec.glyph}
      </Text>
    </Reanimated.View>
  );
});

/**
 * Ambient 120Hz snowfall-like drifting blossoms for the special Profile screen.
 * Non-interactive (pointerEvents="none"), sparse, slow, and automatically unmounts
 * whenever the Profile tab is off-screen OR the app/PWA tab is backgrounded -> 0% idle CPU/GPU.
 */
export const GentleFlowerSnow = React.memo(function GentleFlowerSnow({
  isDark,
  active = true,
}: {
  isDark: boolean;
  active?: boolean;
}) {
  const { width, height } = useWindowDimensions();
  const [isForeground, setIsForeground] = useState(() =>
    Platform.OS === 'web'
      ? typeof document === 'undefined' || !document.hidden
      : AppState.currentState === 'active'
  );

  useEffect(() => {
    if (Platform.OS === 'web') {
      if (typeof document === 'undefined') return;
      const onVis = () => setIsForeground(!document.hidden);
      document.addEventListener('visibilitychange', onVis);
      return () => document.removeEventListener('visibilitychange', onVis);
    }
    const sub = AppState.addEventListener('change', (next) => {
      setIsForeground(next === 'active');
    });
    return () => sub.remove();
  }, []);

  if (!active || !isForeground) return null;

  const accentColor = isDark ? '#F9A8D4' : '#F472B6';

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.layer]}>
      {FLOWER_SPECS.map((spec) => (
        <DriftingFlower
          key={spec.id}
          spec={spec}
          screenW={width}
          screenH={height}
          accentColor={accentColor}
        />
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  layer: {
    overflow: 'hidden',
    zIndex: 5,
  },
  petal: {
    position: 'absolute',
    top: 0,
  },
});
