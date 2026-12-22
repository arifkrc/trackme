import React, { useEffect, useState } from 'react';
import { Animated, type StyleProp, type ViewStyle } from 'react-native';

import { APPLE_EASE } from '@/utils/softMotion';

interface SoftEnterViewProps {
  animate: boolean;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

/**
 * Smooth 60fps native-driver entrance wrapper for newly created list items
 * (when added via '+' modals: Habit, Goal, Expense, Recurring Payment, Reminder).
 */
export function SoftEnterView({ animate, style, children }: SoftEnterViewProps) {
  const [translateY] = useState(() => new Animated.Value(animate ? 16 : 0));
  const [scale] = useState(() => new Animated.Value(animate ? 0.955 : 1));
  const [opacity] = useState(() => new Animated.Value(animate ? 0 : 1));

  useEffect(() => {
    if (!animate) return;
    translateY.setValue(16);
    scale.setValue(0.955);
    opacity.setValue(0);

    Animated.parallel([
      Animated.timing(translateY, {
        toValue: 0,
        duration: 320,
        easing: APPLE_EASE,
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.timing(scale, {
          toValue: 1.016,
          duration: 210,
          easing: APPLE_EASE,
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 1,
          duration: 150,
          easing: APPLE_EASE,
          useNativeDriver: true,
        }),
      ]),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
      }),
    ]).start();
  }, [animate, translateY, scale, opacity]);

  return (
    <Animated.View
      style={[
        style,
        {
          opacity,
          transform: [{ translateY }, { scale }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}
