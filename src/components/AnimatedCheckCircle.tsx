import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedPath = Animated.createAnimatedComponent(Path);

const RADIUS = 10;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS; // ~62.83
const CHECK_PATH_LENGTH = 18;

interface AnimatedCheckCircleProps {
  checked: boolean;
  size?: number;
  activeColor: string;
  inactiveBorderColor: string;
  checkColor?: string;
}

/**
 * Tactile animated completion checkbox:
 * 1. Emerald border sweeps 360deg around the circle
 * 2. Soft fill blooms + gentle outer ripple
 * 3. Checkmark draws smoothly from bottom vertex upward
 */
function AnimatedCheckCircleInner({
  checked,
  size = 24,
  activeColor,
  inactiveBorderColor,
  checkColor = '#FFFFFF',
}: AnimatedCheckCircleProps) {
  const prevCheckedRef = useRef(checked);

  const [ringOffset] = useState(
    () => new Animated.Value(checked ? 0 : CIRCUMFERENCE)
  );
  const [fillOpacity] = useState(() => new Animated.Value(checked ? 1 : 0));
  const [checkOffset] = useState(
    () => new Animated.Value(checked ? 0 : CHECK_PATH_LENGTH)
  );
  const [popScale] = useState(() => new Animated.Value(1));
  const [rippleScale] = useState(() => new Animated.Value(0.85));
  const [rippleOpacity] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const wasChecked = prevCheckedRef.current;
    prevCheckedRef.current = checked;

    if (checked && !wasChecked) {
      ringOffset.setValue(CIRCUMFERENCE);
      fillOpacity.setValue(0);
      checkOffset.setValue(CHECK_PATH_LENGTH);
      rippleScale.setValue(0.85);
      rippleOpacity.setValue(0.5);

      Animated.parallel([
        // 1. Borderline ring sweep
        Animated.timing(ringOffset, {
          toValue: 0,
          duration: 270,
          easing: Easing.bezier(0.22, 1, 0.36, 1),
          useNativeDriver: false,
        }),
        // 2. Soft fill bloom
        Animated.sequence([
          Animated.delay(75),
          Animated.timing(fillOpacity, {
            toValue: 1,
            duration: 210,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: false,
          }),
        ]),
        // 3. Bottom-up checkmark stroke drawing
        Animated.sequence([
          Animated.delay(115),
          Animated.timing(checkOffset, {
            toValue: 0,
            duration: 260,
            easing: Easing.bezier(0.22, 1, 0.36, 1),
            useNativeDriver: false,
          }),
        ]),
        // 4. Gentle tactile pop
        Animated.sequence([
          Animated.delay(90),
          Animated.timing(popScale, {
            toValue: 1.13,
            duration: 130,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(popScale, {
            toValue: 1,
            duration: 150,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
        // 5. Soft outer completion ripple
        Animated.parallel([
          Animated.timing(rippleScale, {
            toValue: 1.52,
            duration: 400,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(rippleOpacity, {
            toValue: 0,
            duration: 400,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
        ]),
      ]).start();
    } else if (!checked && wasChecked) {
      Animated.parallel([
        Animated.timing(checkOffset, {
          toValue: CHECK_PATH_LENGTH,
          duration: 140,
          easing: Easing.in(Easing.quad),
          useNativeDriver: false,
        }),
        Animated.timing(fillOpacity, {
          toValue: 0,
          duration: 150,
          easing: Easing.in(Easing.quad),
          useNativeDriver: false,
        }),
        Animated.timing(ringOffset, {
          toValue: CIRCUMFERENCE,
          duration: 180,
          easing: Easing.in(Easing.quad),
          useNativeDriver: false,
        }),
      ]).start();
    }
  }, [checked, ringOffset, fillOpacity, checkOffset, popScale, rippleScale, rippleOpacity]);

  return (
    <View style={[styles.wrap, { width: size, height: size }]}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.ripple,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            borderColor: activeColor,
            opacity: rippleOpacity,
            transform: [{ scale: rippleScale }],
          },
        ]}
      />
      <Animated.View style={{ transform: [{ scale: popScale }] }}>
        <Svg width={size} height={size} viewBox="0 0 24 24">
          {/* Base inactive outline */}
          <Circle
            cx={12}
            cy={12}
            r={RADIUS}
            fill="none"
            stroke={inactiveBorderColor}
            strokeWidth={2}
          />
          {/* Animated fill bloom */}
          <AnimatedCircle
            cx={12}
            cy={12}
            r={RADIUS}
            fill={activeColor}
            fillOpacity={fillOpacity}
          />
          {/* Animated emerald border sweep */}
          <AnimatedCircle
            cx={12}
            cy={12}
            r={RADIUS}
            fill="none"
            stroke={activeColor}
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeDasharray={`${CIRCUMFERENCE} ${CIRCUMFERENCE}`}
            strokeDashoffset={ringOffset}
            rotation={-90}
            origin="12, 12"
          />
          {/* Animated bottom-up checkmark stroke */}
          <AnimatedPath
            d="M 6.5 12.6 L 10.3 16.3 L 17.8 8.0"
            fill="none"
            stroke={checkColor}
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={`${CHECK_PATH_LENGTH} ${CHECK_PATH_LENGTH}`}
            strokeDashoffset={checkOffset}
          />
        </Svg>
      </Animated.View>
    </View>
  );
}

export const AnimatedCheckCircle = React.memo(AnimatedCheckCircleInner);

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  ripple: {
    position: 'absolute',
    borderWidth: 1.5,
  },
});
