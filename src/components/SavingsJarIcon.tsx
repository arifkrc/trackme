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
  Circle,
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
  /** Fill ratio (0..1 normal, >1 renders overflowing coins/bills brimming out of the lid!) */
  progress: number;
  size?: number;
  fillColor: string;
  fillColorLight: string;
  strokeColor: string;
  emptyBgColor: string;
  /** Incrementing this counter triggers a 120Hz UI-thread coin/banknote drop + jar bounce */
  coinDropKey?: number;
  /**
   * Deposit-to-target ratio (delta / target):
   * - < 0.05: single golden coin
   * - 0.05..0.20: 2–3 cascading coins
   * - >= 0.20: emerald banknote (kağıt para) + cascading coins!
   */
  lastDepositRatio?: number;
  /** Currency symbol rendered on falling coins & bills (default: '₺') */
  currencySymbol?: string;
}

/**
 * Custom liquid-filling Kumbara (Savings Jar) SVG with:
 * - Overflowing gold coins & emerald bill crown whenever saved > target (progress > 1)
 * - Ratio-aware 120Hz Reanimated deposit animation (1 coin, multi-coin burst, or banknote + coins)
 */
export const SavingsJarIcon = React.memo(function SavingsJarIcon({
  progress,
  size = 48,
  fillColor,
  fillColorLight,
  strokeColor,
  emptyBgColor,
  coinDropKey = 0,
  lastDepositRatio = 0.05,
  currencySymbol = '₺',
}: SavingsJarIconProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const clipId = `jar_clip_${uid}`;
  const gradId = `jar_grad_${uid}`;

  const isOverflowing = progress > 1.001;
  const clamped = Math.max(0, Math.min(1, progress));
  // Jar body spans y = 17..56 (height = 39)
  const bodyTop = 17;
  const bodyBottom = 56;
  const bodyHeight = bodyBottom - bodyTop;
  const fillHeight = clamped * bodyHeight;
  const fillY = bodyBottom - fillHeight;
  const waveY = Math.max(bodyTop + 1, fillY);

  // 100% UI-thread Reanimated coin/banknote-drop & jar squish/bounce
  const prevDropKeyRef = useRef(coinDropKey);
  const coin1Y = useSharedValue(-22);
  const coin1Opacity = useSharedValue(0);
  const coin1Scale = useSharedValue(0.6);
  const coin1FlipX = useSharedValue(1);

  const coin2Y = useSharedValue(-26);
  const coin2Opacity = useSharedValue(0);
  const coin2X = useSharedValue(-8);

  const billY = useSharedValue(-30);
  const billOpacity = useSharedValue(0);
  const billScale = useSharedValue(0.7);
  const billRotate = useSharedValue(-16);

  const jarScaleX = useSharedValue(1);
  const jarScaleY = useSharedValue(1);

  useEffect(() => {
    if (coinDropKey > 0 && coinDropKey !== prevDropKeyRef.current) {
      prevDropKeyRef.current = coinDropKey;
      const tier =
        lastDepositRatio >= 0.2 ? 'bill' : lastDepositRatio >= 0.05 ? 'multi' : 'single';

      // Primary coin always drops
      coin1Y.set(-24);
      coin1Opacity.set(0);
      coin1Scale.set(0.65);
      coin1FlipX.set(1);

      coin1Opacity.set(
        withSequence(
          withTiming(1, { duration: 70, easing: Easing.out(Easing.quad) }),
          withDelay(175, withTiming(0, { duration: 95, easing: Easing.in(Easing.quad) }))
        )
      );
      coin1Scale.set(
        withSequence(
          withTiming(1.08, { duration: 95, easing: Easing.out(Easing.back(1.6)) }),
          withTiming(0.42, { duration: 245, easing: Easing.in(Easing.cubic) })
        )
      );
      coin1FlipX.set(
        withSequence(
          withTiming(0.35, { duration: 95 }),
          withTiming(1, { duration: 95 }),
          withTiming(0.45, { duration: 95 })
        )
      );
      coin1Y.set(
        withSequence(
          withTiming(-28, { duration: 70, easing: Easing.out(Easing.quad) }),
          withTiming(8, { duration: 270, easing: Easing.in(Easing.cubic) })
        )
      );

      // Medium & Large deposits: second cascading coin
      if (tier === 'multi' || tier === 'bill') {
        coin2Y.set(-28);
        coin2X.set(-9);
        coin2Opacity.set(0);

        coin2Opacity.set(
          withDelay(
            85,
            withSequence(
              withTiming(1, { duration: 65 }),
              withDelay(165, withTiming(0, { duration: 90 }))
            )
          )
        );
        coin2X.set(
          withDelay(85, withTiming(1, { duration: 270, easing: Easing.inOut(Easing.quad) }))
        );
        coin2Y.set(
          withDelay(85, withTiming(9, { duration: 275, easing: Easing.in(Easing.cubic) }))
        );
      }

      // Large deposit (>=20% of target): crisp emerald banknote flutters into the jar!
      if (tier === 'bill') {
        billY.set(-34);
        billOpacity.set(0);
        billScale.set(0.75);
        billRotate.set(-18);

        billOpacity.set(
          withSequence(
            withTiming(1, { duration: 85 }),
            withDelay(230, withTiming(0, { duration: 110 }))
          )
        );
        billScale.set(
          withSequence(
            withTiming(1.08, { duration: 110, easing: Easing.out(Easing.back(1.4)) }),
            withTiming(0.38, { duration: 300, easing: Easing.in(Easing.cubic) })
          )
        );
        billRotate.set(
          withSequence(
            withTiming(10, { duration: 140, easing: Easing.inOut(Easing.quad) }),
            withTiming(-6, { duration: 140, easing: Easing.inOut(Easing.quad) }),
            withTiming(0, { duration: 120 })
          )
        );
        billY.set(
          withSequence(
            withTiming(-36, { duration: 80 }),
            withTiming(8, { duration: 330, easing: Easing.in(Easing.cubic) })
          )
        );
      }

      // Jar squish scales with deposit size!
      const squishX = tier === 'bill' ? 1.15 : tier === 'multi' ? 1.12 : 1.09;
      const squishY = tier === 'bill' ? 0.85 : tier === 'multi' ? 0.88 : 0.91;
      jarScaleX.set(
        withDelay(
          215,
          withSequence(
            withTiming(squishX, { duration: 85, easing: Easing.out(Easing.quad) }),
            withSpring(1, { stiffness: 360, damping: 15, mass: 0.7 })
          )
        )
      );
      jarScaleY.set(
        withDelay(
          215,
          withSequence(
            withTiming(squishY, { duration: 85, easing: Easing.out(Easing.quad) }),
            withSpring(1, { stiffness: 360, damping: 15, mass: 0.7 })
          )
        )
      );
    }
  }, [
    coinDropKey,
    lastDepositRatio,
    coin1Y,
    coin1Opacity,
    coin1Scale,
    coin1FlipX,
    coin2Y,
    coin2Opacity,
    coin2X,
    billY,
    billOpacity,
    billScale,
    billRotate,
    jarScaleX,
    jarScaleY,
  ]);

  const coin1Style = useAnimatedStyle(() => ({
    opacity: coin1Opacity.value,
    transform: [
      { translateY: coin1Y.value },
      { scale: coin1Scale.value },
      { scaleX: coin1FlipX.value },
    ],
  }));

  const coin2Style = useAnimatedStyle(() => ({
    opacity: coin2Opacity.value,
    transform: [{ translateX: coin2X.value }, { translateY: coin2Y.value }],
  }));

  const billStyle = useAnimatedStyle(() => ({
    opacity: billOpacity.value,
    transform: [
      { translateY: billY.value },
      { scale: billScale.value },
      { rotate: `${billRotate.value}deg` },
    ],
  }));

  const jarAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: jarScaleX.value }, { scaleY: jarScaleY.value }],
  }));

  const coinSize = Math.max(15, Math.round(size * 0.35));
  const billW = Math.max(24, Math.round(size * 0.56));
  const billH = Math.max(14, Math.round(size * 0.32));
  const sym = currencySymbol.slice(0, 1);

  return (
    <View style={[styles.wrap, { width: size, height: size }]}>
      {/* Emerald Banknote (Kağıt Para) for large deposits (>=20% of target) */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.bill,
          { width: billW, height: billH, borderRadius: 4 },
          billStyle,
        ]}
      >
        <View style={styles.billInnerRing}>
          <Text style={[styles.billText, { fontSize: Math.max(8, Math.round(billH * 0.58)) }]}>
            {sym}
          </Text>
        </View>
      </Animated.View>

      {/* Secondary cascading coin */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.coin,
          {
            width: Math.max(12, coinSize - 3),
            height: Math.max(12, coinSize - 3),
            borderRadius: coinSize / 2,
          },
          coin2Style,
        ]}
      >
        <Text style={[styles.coinText, { fontSize: Math.max(8, Math.round(coinSize * 0.48)) }]}>
          {sym}
        </Text>
      </Animated.View>

      {/* Primary golden coin */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.coin,
          {
            width: coinSize,
            height: coinSize,
            borderRadius: coinSize / 2,
          },
          coin1Style,
        ]}
      >
        <Text
          style={[
            styles.coinText,
            { fontSize: Math.max(9, Math.round(coinSize * 0.54)) },
          ]}
        >
          {sym}
        </Text>
      </Animated.View>

      <Animated.View style={jarAnimStyle}>
        <Svg width={size} height={size} viewBox="0 0 64 64">
          <Defs>
            <ClipPath id={clipId}>
              <Path d="M21 17 H43 C49.5 17 54 22.5 54 29.5 V43 C54 50.5 48.5 56 41 56 H23 C15.5 56 10 50.5 10 43 V29.5 C10 22.5 14.5 17 21 17 Z" />
            </ClipPath>
            <SvgGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={fillColorLight} stopOpacity="0.95" />
              <Stop offset="1" stopColor={fillColor} stopOpacity="1" />
            </SvgGradient>
          </Defs>

          {/* Overflowing coins & emerald banknote peeking above lid when saved > target! */}
          {isOverflowing && (
            <>
              {/* Folded banknote sticking out of the top */}
              <Rect
                x="26"
                y="1.5"
                width="14"
                height="9"
                rx="2"
                fill="#10B981"
                stroke="#059669"
                strokeWidth="1.2"
                transform="rotate(-12 33 6)"
              />
              {/* Overflowing gold coins heaped on the lid */}
              <Circle cx="23.5" cy="7.5" r="4.2" fill="#F59E0B" stroke="#FEF3C7" strokeWidth="1.1" />
              <Circle cx="39.5" cy="7.2" r="4.4" fill="#FBBF24" stroke="#FEF3C7" strokeWidth="1.1" />
              <Circle cx="31.8" cy="5.8" r="4.6" fill="#F59E0B" stroke="#FEF3C7" strokeWidth="1.2" />
              {/* Tiny sparkle dots */}
              <Circle cx="15" cy="8" r="1.4" fill="#FBBF24" />
              <Circle cx="49" cy="9" r="1.5" fill="#34D399" />
            </>
          )}

          {/* Jar Lid / Coin Slot Top */}
          <Rect
            x="21"
            y="9"
            width="22"
            height="6.5"
            rx="3.25"
            fill={isOverflowing ? '#FEF3C7' : emptyBgColor}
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
    zIndex: 6,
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
  bill: {
    position: 'absolute',
    top: 0,
    zIndex: 5,
    backgroundColor: '#10B981',
    borderWidth: 1.4,
    borderColor: '#A7F3D0',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 3,
  },
  billInnerRing: {
    width: '74%',
    height: '74%',
    borderRadius: 99,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  billText: {
    color: '#FFFFFF',
    fontFamily: FONTS.displayBold,
    includeFontPadding: false,
  },
});
