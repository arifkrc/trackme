import React, { useEffect, useRef, useState } from 'react';
import {
  LayoutChangeEvent,
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { AppText as Text } from '@/components/AppText';

import { useTheme } from '@/store/AppContext';
import { FONTS } from '@/theme/typography';

export interface SegmentOption<T extends string> {
  id: T;
  label: string;
}

interface SoftSegmentedControlProps<T extends string> {
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (next: T) => void;
  style?: StyleProp<ViewStyle>;
  fontSize?: number;
  verticalPadding?: number;
}

const TRACK_PADDING = 3;

const SEGMENT_EASE = Easing.bezier(0.22, 1, 0.36, 1);

/**
 * Liquid-smooth sliding segmented control:
 * Active pill glides horizontally on the Reanimated UI thread (240ms Apple deceleration)
 * with airy light-neutral / crisp dark-elevated surfaces and zero Android text clipping.
 */
export function SoftSegmentedControl<T extends string>({
  options,
  value,
  onChange,
  style,
  fontSize = 12,
  verticalPadding = 7.5,
}: SoftSegmentedControlProps<T>) {
  const { palette } = useTheme();
  const [trackWidth, setTrackWidth] = useState(0);
  const slideX = useSharedValue(0);
  const initializedRef = useRef(false);

  const activeIndex = Math.max(
    0,
    options.findIndex((o) => o.id === value)
  );
  const innerWidth = Math.max(0, trackWidth - TRACK_PADDING * 2);
  const pillWidth = options.length > 0 ? innerWidth / options.length : 0;

  useEffect(() => {
    if (pillWidth <= 0) return;
    const targetX = activeIndex * pillWidth;
    if (!initializedRef.current) {
      slideX.value = targetX;
      initializedRef.current = true;
      return;
    }
    slideX.value = withTiming(targetX, {
      duration: 240,
      easing: SEGMENT_EASE,
    });
  }, [activeIndex, pillWidth, slideX]);

  const pillAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: slideX.value }],
  }));

  const handleLayout = (event: LayoutChangeEvent) => {
    const w = event.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - trackWidth) > 0.5) {
      setTrackWidth(w);
    }
  };

  return (
    <View
      onLayout={handleLayout}
      style={[
        styles.track,
        {
          backgroundColor: palette.segmentTrack,
          borderColor: palette.borderSoft,
        },
        style,
      ]}
    >
      {pillWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.activePill,
            {
              width: pillWidth,
              backgroundColor: palette.segmentPill,
              borderColor: palette.segmentPillBorder,
            },
            pillAnimStyle,
          ]}
        />
      )}

      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <Pressable
            key={opt.id}
            onPress={() => {
              if (opt.id !== value) onChange(opt.id);
            }}
            style={[styles.btn, { paddingVertical: verticalPadding }]}
          >
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.1}
              style={[
                styles.label,
                {
                  fontSize,
                  color: active ? palette.blue : palette.muted,
                },
              ]}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    borderRadius: 15,
    borderWidth: 1,
    padding: TRACK_PADDING,
    position: 'relative',
  },
  activePill: {
    position: 'absolute',
    top: TRACK_PADDING,
    bottom: TRACK_PADDING,
    left: TRACK_PADDING,
    borderRadius: 11,
    borderWidth: StyleSheet.hairlineWidth,
    ...Platform.select({
      ios: {
        shadowColor: '#111827',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.07,
        shadowRadius: 3,
      },
      android: {
        elevation: 1,
      },
      default: {
        shadowColor: '#111827',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.06,
        shadowRadius: 3,
      },
    }),
  },
  btn: {
    flex: 1,
    paddingHorizontal: 2,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  label: {
    width: '100%',
    textAlign: 'center',
    fontFamily: FONTS.bodyBold,
    includeFontPadding: false,
    letterSpacing: 0,
  },
});
