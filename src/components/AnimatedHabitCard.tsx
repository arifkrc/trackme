import React, { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { AnimatedCheckCircle } from '@/components/AnimatedCheckCircle';
import { AppText as Text } from '@/components/AppText';
import type { ThemePalette } from '@/theme/colors';
import { FONTS } from '@/theme/typography';
import type { HabitItem } from '@/types/app';
import {
  getFrequencyLabelTR,
  getHabitFrequency,
  getHabitIntervalDays,
  getIntervalLabelTR,
} from '@/utils/habitVisibility';

export const HABIT_LAYOUT_TRANSITION = LinearTransition.duration(280).easing(
  Easing.bezier(0.22, 1, 0.36, 1)
);

const HABIT_ENTERING = FadeInDown.duration(250).easing(
  Easing.bezier(0.22, 1, 0.36, 1)
);

interface AnimatedHabitCardProps {
  habit: HabitItem;
  isDone: boolean;
  isNew: boolean;
  isFutureDay: boolean;
  isExpanded: boolean;
  /** Raw persisted step state for this habit on selected date (undefined when untouched — preserves React.memo!) */
  stepState?: boolean[];
  palette: ThemePalette;
  onToggleHabit: (habitId: string) => void;
  onToggleExpand: (habitId: string) => void;
  onToggleStep: (habitId: string, stepIndex: number) => void;
}

/**
 * 120Hz Reanimated UI-thread Habit Card:
 * - Zero JS setTimeout, zero unmount/remount between Yapılacaklar & Yapılanlar!
 * - LinearTransition glides the exact same native view smoothly to its new slot on the UI thread
 *   while every sibling glides smoothly out of the way.
 */
function AnimatedHabitCardInner({
  habit,
  isDone,
  isNew,
  isFutureDay,
  isExpanded,
  stepState,
  palette,
  onToggleHabit,
  onToggleExpand,
  onToggleStep,
}: AnimatedHabitCardProps) {
  const prevDoneRef = useRef(isDone);
  const pulseScale = useSharedValue(1);

  useEffect(() => {
    if (prevDoneRef.current !== isDone) {
      prevDoneRef.current = isDone;
      pulseScale.value = withSequence(
        withTiming(1.018, { duration: 100, easing: Easing.out(Easing.quad) }),
        withTiming(1, { duration: 180, easing: Easing.bezier(0.22, 1, 0.36, 1) })
      );
    }
  }, [isDone, pulseScale]);

  const cardAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseScale.value }],
  }));

  const isRoutine = habit.type === 'routine' && Array.isArray(habit.steps);
  const freq = getHabitFrequency(habit);
  const intervalDays = getHabitIntervalDays(habit);

  const doneStepsCount =
    isRoutine && habit.steps
      ? stepState
        ? stepState.filter(Boolean).length
        : isDone
        ? habit.steps.length
        : 0
      : 0;

  return (
    <Animated.View
      layout={HABIT_LAYOUT_TRANSITION}
      entering={isNew ? HABIT_ENTERING : undefined}
      style={[
        styles.habitCard,
        {
          backgroundColor: isDone
            ? palette.mode === 'dark'
              ? 'rgba(52, 211, 153, 0.07)'
              : 'rgba(5, 150, 105, 0.045)'
            : palette.surface,
          borderColor: isDone ? palette.emeraldBorder : palette.border,
        },
        cardAnimStyle,
      ]}
    >
      <View style={styles.habitRow}>
        <Pressable
          disabled={isFutureDay}
          onPress={() => onToggleHabit(habit.id)}
          hitSlop={8}
          style={styles.checkPressArea}
        >
          <AnimatedCheckCircle
            checked={isDone}
            size={25}
            activeColor={palette.emerald}
            inactiveBorderColor={isFutureDay ? palette.borderSoft : palette.blue}
          />
        </Pressable>

        <View style={styles.habitTextWrap}>
          <Text
            numberOfLines={1}
            style={[
              styles.habitTitle,
              { color: isDone ? palette.mutedLight : palette.ink },
              isDone && styles.strikeText,
            ]}
          >
            {habit.title}
          </Text>
          <View style={styles.habitMetaRow}>
            {(freq !== 'daily' || intervalDays > 1) && (
              <View
                style={[
                  styles.freqBadge,
                  {
                    backgroundColor:
                      freq === 'monthly' ? palette.amberBg : palette.blueSoft,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.freqBadgeText,
                    {
                      color: freq === 'monthly' ? palette.amberText : palette.blue,
                    },
                  ]}
                >
                  {freq !== 'daily'
                    ? getFrequencyLabelTR(freq)
                    : getIntervalLabelTR(intervalDays)}
                </Text>
              </View>
            )}
            <Text
              numberOfLines={1}
              style={[
                styles.habitMeta,
                { color: isRoutine ? palette.blue : palette.mutedLight },
              ]}
            >
              {isRoutine && habit.steps
                ? `Rutin · ${doneStepsCount}/${habit.steps.length} adım`
                : habit.tag}
            </Text>
          </View>
        </View>

        {isRoutine && (
          <Pressable
            onPress={() => onToggleExpand(habit.id)}
            style={[styles.expandChip, { backgroundColor: palette.blueSoft }]}
          >
            <Text style={[styles.expandChipText, { color: palette.blue }]}>
              {isExpanded ? 'Gizle' : 'Adımlar'}
            </Text>
          </Pressable>
        )}
      </View>

      {isRoutine && isExpanded && habit.steps && (
        <View style={[styles.stepsList, { borderTopColor: palette.border }]}>
          {habit.steps.map((step, idx) => {
            const checked = stepState ? Boolean(stepState[idx]) : isDone;
            return (
              <Pressable
                key={`${habit.id}_step_${idx}`}
                disabled={isFutureDay}
                onPress={() => onToggleStep(habit.id, idx)}
                style={[
                  styles.stepRow,
                  {
                    backgroundColor: checked ? palette.emeraldBg : palette.surfaceTint,
                    borderWidth: 1,
                    borderColor: checked ? palette.emeraldBorder : 'transparent',
                  },
                ]}
              >
                <AnimatedCheckCircle
                  checked={checked}
                  size={21}
                  activeColor={palette.emerald}
                  inactiveBorderColor={isFutureDay ? palette.borderSoft : palette.blue}
                />
                <Text
                  style={[
                    styles.stepLabel,
                    { color: checked ? palette.mutedLight : palette.inkSecondary },
                    checked && styles.strikeText,
                  ]}
                >
                  {step}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </Animated.View>
  );
}

export const AnimatedHabitCard = React.memo(AnimatedHabitCardInner);

const styles = StyleSheet.create({
  habitCard: {
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  habitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  checkPressArea: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  habitTextWrap: {
    flex: 1,
  },
  habitTitle: {
    fontSize: 15.5,
    lineHeight: 20,
    fontFamily: FONTS.bodySemiBold,
    includeFontPadding: false,
  },
  strikeText: {
    textDecorationLine: 'line-through',
  },
  habitMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2.5,
  },
  freqBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
  },
  freqBadgeText: {
    fontSize: 10,
    fontFamily: FONTS.bodyBold,
    includeFontPadding: false,
  },
  habitMeta: {
    fontSize: 12,
    fontFamily: FONTS.bodyMedium,
    includeFontPadding: false,
    flexShrink: 1,
  },
  expandChip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 10,
  },
  expandChipText: {
    fontSize: 11.5,
    fontFamily: FONTS.bodyBold,
    includeFontPadding: false,
  },
  stepsList: {
    borderTopWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 6,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 11,
  },
  stepLabel: {
    flex: 1,
    fontSize: 13.5,
    fontFamily: FONTS.bodyMedium,
    includeFontPadding: false,
  },
});
