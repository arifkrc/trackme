import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';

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
import { playCompletionChime } from '@/utils/notifications';

export const HABIT_LAYOUT_TRANSITION = LinearTransition.duration(320).easing(
  Easing.bezier(0.22, 1, 0.36, 1)
);

const HABIT_ENTERING = FadeInDown.duration(250).easing(
  Easing.bezier(0.22, 1, 0.36, 1)
);

const FOCUS_PHASE_MS = 110;
const SMOOTH_EASE = Easing.bezier(0.22, 1, 0.36, 1);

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
  onLongPressHabit?: (habitId: string) => void;
  onToggleExpand: (habitId: string) => void;
  onToggleStep: (habitId: string, stepIndex: number) => void;
}

/**
 * 2-Stage Layered 120Hz Reanimated Habit Card:
 * - Stage 1 (0-120ms, pure UI thread): instant checkmark fill + subtle focus scale (1 -> 1.025) + haptic
 * - Stage 2 (layered glide via zIndex + Android elevation + LinearTransition):
 *   * Completing (Todo -> Done): drops to zIndex: 0, scale: 0.97, opacity: 0.85 -> glides BEHIND sibling cards (zIndex: 2)
 *   * Uncompleting (Done -> Todo): lifts to zIndex: 20, elevation: 6, scale: 1.03 -> glides OVER sibling cards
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
  onLongPressHabit,
  onToggleExpand,
  onToggleStep,
}: AnimatedHabitCardProps) {
  const [optimisticDone, setOptimisticDone] = useState<boolean | null>(null);
  const stageTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 100% UI-thread SharedValues — ZERO React state changes during the glide!
  const cardScale = useSharedValue(1);
  const cardOpacity = useSharedValue(1);
  const cardZIndex = useSharedValue(2);

  // Sync optimistic check when global state catches up
  const displayDone = optimisticDone !== null ? optimisticDone : isDone;
  if (optimisticDone !== null && optimisticDone === isDone) {
    setOptimisticDone(null);
  }

  useEffect(() => {
    return () => {
      if (stageTimerRef.current) clearTimeout(stageTimerRef.current);
    };
  }, []);

  const handleCheckboxPress = () => {
    if (isFutureDay) return;
    if (stageTimerRef.current) clearTimeout(stageTimerRef.current);

    const nextDone = !displayDone;
    setOptimisticDone(nextDone);

    if (Platform.OS !== 'web') {
      Haptics.impactAsync(
        nextDone ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Soft
      ).catch(() => {});
    }
    if (nextDone) {
      playCompletionChime();
    }

    if (nextDone) {
      // Completing (Todo -> Done):
      // Set zIndex: 0 BEFORE reorder starts, then run Focus -> Behind-Glide -> Settle purely on UI thread!
      cardZIndex.set(0);
      cardScale.set(
        withSequence(
          withTiming(1.022, { duration: 100, easing: Easing.out(Easing.quad) }),
          withTiming(0.97, { duration: 180, easing: Easing.out(Easing.cubic) }),
          withDelay(
            130,
            withTiming(1, { duration: 180, easing: SMOOTH_EASE }, (finished) => {
              'worklet';
              if (finished) cardZIndex.set(2);
            })
          )
        )
      );
      cardOpacity.set(
        withSequence(
          withDelay(100, withTiming(0.86, { duration: 160, easing: Easing.out(Easing.quad) })),
          withDelay(140, withTiming(1, { duration: 180, easing: Easing.out(Easing.quad) }))
        )
      );
    } else {
      // Uncompleting (Done -> Todo):
      // Lift zIndex: 20 BEFORE reorder starts (no mid-frame Android elevation shadow rebuild jank!),
      // glide smoothly OVER siblings, and settle purely on UI thread!
      cardZIndex.set(20);
      cardOpacity.set(1);
      cardScale.set(
        withSequence(
          withTiming(1.028, { duration: 105, easing: Easing.out(Easing.quad) }),
          withDelay(
            260,
            withTiming(1, { duration: 180, easing: SMOOTH_EASE }, (finished) => {
              'worklet';
              if (finished) cardZIndex.set(2);
            })
          )
        )
      );
    }

    stageTimerRef.current = setTimeout(() => {
      onToggleHabit(habit.id);
    }, FOCUS_PHASE_MS);
  };

  const cardAnimStyle = useAnimatedStyle(() => ({
    zIndex: cardZIndex.value,
    transform: [{ scale: cardScale.value }],
    opacity: cardOpacity.value,
  }));

  const isRoutine = habit.type === 'routine' && Array.isArray(habit.steps);
  const freq = getHabitFrequency(habit);
  const intervalDays = getHabitIntervalDays(habit);

  const doneStepsCount =
    isRoutine && habit.steps
      ? stepState
        ? habit.steps.filter((_, idx) => Boolean(stepState[idx])).length
        : displayDone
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
          backgroundColor: displayDone
            ? palette.mode === 'dark'
              ? 'rgba(52, 211, 153, 0.07)'
              : 'rgba(5, 150, 105, 0.045)'
            : palette.surface,
          borderColor: displayDone ? palette.emeraldBorder : palette.border,
        },
        cardAnimStyle,
      ]}
    >
      <View style={styles.habitRow}>
        <Pressable
          disabled={isFutureDay}
          onPress={handleCheckboxPress}
          hitSlop={8}
          style={styles.checkPressArea}
        >
          <AnimatedCheckCircle
            checked={displayDone}
            size={25}
            activeColor={palette.emerald}
            inactiveBorderColor={isFutureDay ? palette.borderSoft : palette.blue}
          />
        </Pressable>

        <Pressable
          onLongPress={() => {
            if (!onLongPressHabit) return;
            if (Platform.OS !== 'web') {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
            }
            onLongPressHabit(habit.id);
          }}
          delayLongPress={320}
          style={styles.habitTextWrap}
        >
          <Text
            numberOfLines={1}
            style={[
              styles.habitTitle,
              { color: displayDone ? palette.mutedLight : palette.ink },
              displayDone && styles.strikeText,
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
        </Pressable>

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
