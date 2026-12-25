import React from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  LinearTransition,
} from 'react-native-reanimated';

const SOFT_EASE = Easing.bezier(0.22, 1, 0.36, 1);
const SOFT_ENTER = FadeInDown.duration(260).easing(SOFT_EASE);
const SOFT_LAYOUT = LinearTransition.duration(240).easing(SOFT_EASE);

interface SoftEnterViewProps {
  animate: boolean;
  /** Optional smooth Reanimated LinearTransition when siblings expand/collapse or delete */
  layoutAnimated?: boolean;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

/**
 * 120Hz Reanimated UI-thread entrance & optional layout wrapper for list items
 * (Expenses, Recurring Payments, Goals, Reminders, Calendar rows).
 */
export function SoftEnterView({
  animate,
  layoutAnimated = false,
  style,
  children,
}: SoftEnterViewProps) {
  return (
    <Animated.View
      entering={animate ? SOFT_ENTER : undefined}
      layout={layoutAnimated ? SOFT_LAYOUT : undefined}
      style={style}
    >
      {children}
    </Animated.View>
  );
}
