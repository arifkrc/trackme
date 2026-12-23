import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { APPLE_EASE } from '@/utils/softMotion';

interface AnimatedCheckCircleProps {
  checked: boolean;
  size?: number;
  activeColor: string;
  inactiveBorderColor: string;
  checkColor?: string;
}

/**
 * 100% native-driver (UI thread) tactile completion checkbox — zero SVG view allocations!
 * Uses pre-cached Ionicons checkmark glyph instead of mounting native RNSVG views per row,
 * guaranteeing instant 60/120fps tap response and zero unmount/remount stutter.
 */
function AnimatedCheckCircleInner({
  checked,
  size = 24,
  activeColor,
  inactiveBorderColor,
  checkColor = '#FFFFFF',
}: AnimatedCheckCircleProps) {
  const prevCheckedRef = useRef(checked);

  const [fillScale] = useState(() => new Animated.Value(checked ? 1 : 0.01));
  const [fillOpacity] = useState(() => new Animated.Value(checked ? 1 : 0));
  const [checkProgress] = useState(() => new Animated.Value(checked ? 1 : 0));
  const [popScale] = useState(() => new Animated.Value(1));
  const [rippleScale] = useState(() => new Animated.Value(0.85));
  const [rippleOpacity] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const wasChecked = prevCheckedRef.current;
    prevCheckedRef.current = checked;

    if (checked && !wasChecked) {
      fillScale.stopAnimation();
      fillOpacity.stopAnimation();
      checkProgress.stopAnimation();
      popScale.stopAnimation();
      rippleScale.stopAnimation();
      rippleOpacity.stopAnimation();

      fillScale.setValue(0.25);
      fillOpacity.setValue(0);
      checkProgress.setValue(0);
      rippleScale.setValue(0.85);
      rippleOpacity.setValue(0.55);

      Animated.parallel([
        Animated.timing(fillScale, {
          toValue: 1,
          duration: 165,
          easing: APPLE_EASE,
          useNativeDriver: true,
        }),
        Animated.timing(fillOpacity, {
          toValue: 1,
          duration: 130,
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.delay(35),
          Animated.timing(checkProgress, {
            toValue: 1,
            duration: 160,
            easing: APPLE_EASE,
            useNativeDriver: true,
          }),
        ]),
        Animated.sequence([
          Animated.timing(popScale, {
            toValue: 1.14,
            duration: 100,
            easing: APPLE_EASE,
            useNativeDriver: true,
          }),
          Animated.timing(popScale, {
            toValue: 1,
            duration: 130,
            easing: APPLE_EASE,
            useNativeDriver: true,
          }),
        ]),
        Animated.timing(rippleScale, {
          toValue: 1.54,
          duration: 250,
          easing: APPLE_EASE,
          useNativeDriver: true,
        }),
        Animated.timing(rippleOpacity, {
          toValue: 0,
          duration: 250,
          useNativeDriver: true,
        }),
      ]).start();
    } else if (!checked && wasChecked) {
      Animated.parallel([
        Animated.timing(fillScale, {
          toValue: 0.2,
          duration: 130,
          easing: APPLE_EASE,
          useNativeDriver: true,
        }),
        Animated.timing(fillOpacity, {
          toValue: 0,
          duration: 120,
          useNativeDriver: true,
        }),
        Animated.timing(checkProgress, {
          toValue: 0,
          duration: 110,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [checked, fillScale, fillOpacity, checkProgress, popScale, rippleScale, rippleOpacity]);

  const checkTranslateY = checkProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [4, 0],
  });
  const checkScale = checkProgress.interpolate({
    inputRange: [0, 0.7, 1],
    outputRange: [0.45, 1.08, 1],
  });

  const radius = size / 2;

  return (
    <View style={[styles.wrap, { width: size, height: size }]}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.ripple,
          {
            width: size,
            height: size,
            borderRadius: radius,
            borderColor: activeColor,
            opacity: rippleOpacity,
            transform: [{ scale: rippleScale }],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.baseRing,
          {
            width: size,
            height: size,
            borderRadius: radius,
            borderColor: inactiveBorderColor,
            transform: [{ scale: popScale }],
          },
        ]}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            styles.fillCircle,
            {
              borderRadius: radius,
              backgroundColor: activeColor,
              opacity: fillOpacity,
              transform: [{ scale: fillScale }],
            },
          ]}
        />
        <Animated.View
          pointerEvents="none"
          style={{
            opacity: checkProgress,
            transform: [{ translateY: checkTranslateY }, { scale: checkScale }],
          }}
        >
          <Ionicons name="checkmark" size={Math.round(size * 0.64)} color={checkColor} />
        </Animated.View>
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
  baseRing: {
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  fillCircle: {
    margin: -2,
  },
});
