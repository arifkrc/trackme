import React, { useEffect, useId, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, {
  ClipPath,
  Defs,
  LinearGradient as SvgGradient,
  Path,
  Rect,
  Stop,
} from 'react-native-svg';

import { AppText as Text } from '@/components/AppText';
import { FONTS } from '@/theme/typography';

interface SavingsJarIconProps {
  /** 0..1 fill ratio inside the piggy-bank / savings jar */
  progress: number;
  size?: number;
  fillColor: string;
  fillColorLight: string;
  strokeColor: string;
  emptyBgColor: string;
  /** Incrementing this counter triggers a 120Hz UI-thread coin-drop + jar bounce animation */
  coinDropKey?: number;
  /** Currency symbol rendered on the falling coin (default: '₺') */
  currencySymbol?: string;
}

/**
 * Custom liquid-filling Kumbara (Savings Jar) SVG with 120Hz Reanimated Coin-Drop:
 * - Rises smoothly from bottom to top as the user approaches 100% of their savings goal.
 * - Drops a golden coin straight into the jar slot with a soft squish-and-bounce on deposit.
 */
export const SavingsJarIcon = React.memo(function SavingsJarIcon({
  progress,
  size = 48,
  fillColor,
  fillColorLight,
  strokeColor,
  emptyBgColor,
  coinDropKey = 0,
  currencySymbol = '₺',
}: SavingsJarIconProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const clipId = `jar_clip_${uid}`;
  const gradId = `jar_grad_${uid}`;

  const clamped = Math.max(0, Math.min(1, progress));
  // Jar body spans y = 17..56 (height = 39)
  const bodyTop = 17;
  const bodyBottom = 56;
  const bodyHeight = bodyBottom - bodyTop;
  const fillHeight = clamped * bodyHeight;
  const fillY = bodyBottom - fillHeight;
  const waveY = Math.max(bodyTop + 1, fillY);

  // 100% UI-thread Reanimated coin-drop & jar squish/bounce
  const prevDropKeyRef = useRef(coinDropKey);
  const coinY = useSharedValue(-22);
  const coinOpacity = useSharedValue(0);
  const coinScale = useSharedValue(0.6);
  const coinFlipX = useSharedValue(1);
  const jarScaleX = useSharedValue(1);
  const jarScaleY = useSharedValue(1);

  useEffect(() => {
    if (coinDropKey > 0 && coinDropKey !== prevDropKeyRef.current) {
      prevDropKeyRef.current = coinDropKey;

      // 1. Coin pops in above the lid, glints, and drops straight into the slot
      coinY.set(-24);
      coinOpacity.set(0);
      coinScale.set(0.65);
      coinFlipX.set(1);

      coinOpacity.set(
        withSequence(
          withTiming(1, { duration: 75, easing: Easing.out(Easing.quad) }),
          withDelay(175, withTiming(0, { duration: 95, easing: Easing.in(Easing.quad) }))
        )
      );
      coinScale.set(
        withSequence(
          withTiming(1.08, { duration: 95, easing: Easing.out(Easing.back(1.6)) }),
          withTiming(0.42, { duration: 245, easing: Easing.in(Easing.cubic) })
        )
      );
      coinFlipX.set(
        withSequence(
          withTiming(0.35, { duration: 95 }),
          withTiming(1, { duration: 95 }),
          withTiming(0.45, { duration: 95 })
        )
      );
      coinY.set(
        withSequence(
          withTiming(-28, { duration: 70, easing: Easing.out(Easing.quad) }),
          withTiming(8, { duration: 270, easing: Easing.in(Easing.cubic) })
        )
      );

      // 2. Jar receives the coin with a playful soft squish & spring rebound
      jarScaleX.set(
        withDelay(
          215,
          withSequence(
            withTiming(1.1, { duration: 85, easing: Easing.out(Easing.quad) }),
            withSpring(1, { stiffness: 360, damping: 16, mass: 0.7 })
          )
        )
      );
      jarScaleY.set(
        withDelay(
          215,
          withSequence(
            withTiming(0.89, { duration: 85, easing: Easing.out(Easing.quad) }),
            withSpring(1, { stiffness: 360, damping: 16, mass: 0.7 })
          )
        )
      );
    }
  }, [coinDropKey, coinY, coinOpacity, coinScale, coinFlipX, jarScaleX, jarScaleY]);

  const coinStyle = useAnimatedStyle(() => ({
    opacity: coinOpacity.value,
    transform: [
      { translateY: coinY.value },
      { scale: coinScale.value },
      { scaleX: coinFlipX.value },
    ],
  }));

  const jarAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: jarScaleX.value }, { scaleY: jarScaleY.value }],
  }));

  const coinSize = Math.max(16, Math.round(size * 0.38));

  return (
    <View style={[styles.wrap, { width: size, height: size }]}>
      {/* Animated golden coin dropping into the jar slot */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.coin,
          {
            width: coinSize,
            height: coinSize,
            borderRadius: coinSize / 2,
          },
          coinStyle,
        ]}
      >
        <Text
          style={[
            styles.coinText,
            { fontSize: Math.max(9, Math.round(coinSize * 0.55)) },
          ]}
        >
          {currencySymbol.slice(0, 1)}
        </Text>
      </Animated.View>

      <Animated.View style={jarAnimStyle}>
        <Svg width={size} height={size} viewBox="0 0 64 64">
          <Defs>
            <ClipPath id={clipId}>
              {/* Smooth rounded jar / piggy-bank interior */}
              <Path d="M21 17 H43 C49.5 17 54 22.5 54 29.5 V43 C54 50.5 48.5 56 41 56 H23 C15.5 56 10 50.5 10 43 V29.5 C10 22.5 14.5 17 21 17 Z" />
            </ClipPath>
            <SvgGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={fillColorLight} stopOpacity="0.95" />
              <Stop offset="1" stopColor={fillColor} stopOpacity="1" />
            </SvgGradient>
          </Defs>

          {/* Jar Lid / Coin Slot Top */}
          <Rect
            x="21"
            y="9"
            width="22"
            height="6.5"
            rx="3.25"
            fill={emptyBgColor}
            stroke={strokeColor}
            strokeWidth="2.2"
          />
          {/* Subtle coin slot line */}
          <Rect
            x="27.5"
            y="11.4"
            width="9"
            height="1.8"
            rx="0.9"
            fill={strokeColor}
            opacity={0.75}
          />

          {/* Empty Jar Background */}
          <Path
            d="M21 17 H43 C49.5 17 54 22.5 54 29.5 V43 C54 50.5 48.5 56 41 56 H23 C15.5 56 10 50.5 10 43 V29.5 C10 22.5 14.5 17 21 17 Z"
            fill={emptyBgColor}
          />

          {/* Clipped Liquid Fill Inside Kumbara */}
          {clamped > 0 && (
            <Path
              clipPath={`url(#${clipId})`}
              d={`M 8 ${waveY.toFixed(1)} Q 20 ${(waveY - 2.6).toFixed(1)} 32 ${waveY.toFixed(
                1
              )} T 56 ${waveY.toFixed(1)} L 56 58 L 8 58 Z`}
              fill={`url(#${gradId})`}
            />
          )}

          {/* Glass Shine Highlight on Left Side */}
          <Path
            d="M16 25 C15 29 15 38 16.5 44"
            stroke="#FFFFFF"
            strokeWidth="2.4"
            strokeLinecap="round"
            opacity={0.45}
          />

          {/* Crisp Outer Jar Outline */}
          <Path
            d="M21 17 H43 C49.5 17 54 22.5 54 29.5 V43 C54 50.5 48.5 56 41 56 H23 C15.5 56 10 50.5 10 43 V29.5 C10 22.5 14.5 17 21 17 Z"
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.4"
          />
        </Svg>
      </Animated.View>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  coin: {
    position: 'absolute',
    top: 2,
    zIndex: 5,
    backgroundColor: '#F59E0B',
    borderWidth: 1.5,
    borderColor: '#FDE68A',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#D97706',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 4,
    elevation: 3,
  },
  coinText: {
    color: '#FFFFFF',
    fontFamily: FONTS.displayBold,
    includeFontPadding: false,
  },
});
