import React, { useEffect } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Reanimated, {
  Easing,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

interface SoftToggleProps {
  value: boolean;
  onValueChange?: () => void;
  activeColor: string;
  inactiveColor: string;
}

const TRACK_W = 44;
const TRACK_H = 24;
const THUMB_SIZE = 20;
const TRAVEL = TRACK_W - THUMB_SIZE - 4;

/**
 * Compact 44x24px 120Hz Reanimated toggle switch.
 * Avoids Android's bulky 48dp native Switch height so setting rows stay tight and uniform.
 */
export const SoftToggle = React.memo(function SoftToggle({
  value,
  onValueChange,
  activeColor,
  inactiveColor,
}: SoftToggleProps) {
  const progress = useSharedValue(value ? 1 : 0);

  useEffect(() => {
    progress.set(
      withTiming(value ? 1 : 0, {
        duration: 190,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
      })
    );
  }, [progress, value]);

  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      progress.value,
      [0, 1],
      [inactiveColor, activeColor]
    ),
  }));

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: progress.value * TRAVEL }],
  }));

  const content = (
    <Reanimated.View style={[styles.track, trackStyle]}>
      <Reanimated.View style={[styles.thumb, thumbStyle]} />
    </Reanimated.View>
  );

  if (!onValueChange) return content;

  return (
    <Pressable
      onPress={onValueChange}
      hitSlop={8}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
    >
      {content}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  track: {
    width: TRACK_W,
    height: TRACK_H,
    borderRadius: TRACK_H / 2,
    padding: 2,
    justifyContent: 'center',
  },
  thumb: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    backgroundColor: '#FFFFFF',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.18,
    shadowRadius: 2,
    elevation: 2,
  },
});
