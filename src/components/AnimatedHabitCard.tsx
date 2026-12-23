import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/AppText';

import { AnimatedCheckCircle } from '@/components/AnimatedCheckCircle';
import type { ThemePalette } from '@/theme/colors';
import { FONTS } from '@/theme/typography';
import type { HabitItem } from '@/types/app';
import {
  getFrequencyLabelTR,
  getHabitFrequency,
  getHabitIntervalDays,
  getIntervalLabelTR,
} from '@/utils/habitVisibility';
import { APPLE_EASE } from '@/utils/softMotion';

export type HabitMotionState =
  | 'idle'
  | 'completing'
  | 'arrivedDone'
  | 'unchecking'
  | 'returning'
  | 'entering';

interface AnimatedHabitCardProps {
  habit: HabitItem;
  isDone: boolean;
  motionState: HabitMotionState;
  /** Non-negative index (0, 1, 2...) when a card ABOVE this one is gliding behind it to Yapılanlar */
  waveIndex: number;
  /** Pure native-driver FLIP token: when a sibling is removed/inserted above, glide smoothly from flipFromY -> 0 */
  flipNonce: number;
  flipFromY: number;
  isFutureDay: boolean;
  isExpanded: boolean;
  /** Raw persisted step state for this habit on selected date (undefined when untouched — preserves React.memo!) */
  stepState?: boolean[];
  palette: ThemePalette;
  onToggleHabit: (habitId: string, isDone: boolean) => void;
  onToggleExpand: (habitId: string) => void;
  onToggleStep: (habitId: string, stepIndex: number) => void;
}

/**
 * 100% native-driver (UI thread) layered habit card choreography — zero LayoutAnimation collisions:
 * - Completing (Yapılacaklar -> Yapılanlar): Instant crisp emerald focus (90ms), then glides
 *   smoothly downward BEHIND the items below (zIndex: 1) while those items gently wave/ripple.
 *   On arrival in Yapılanlar ('arrivedDone'), settles smoothly from slightly above.
 * - Unchecking (Yapılanlar -> Yapılacaklar): Lifts IN FRONT (zIndex: 30, scale 1.03) and glides
 *   upward; on arrival in Yapılacaklar ('returning'), glides smoothly over the front into its slot
 *   while siblings below make room via pure native-driver FLIP (zero frame drop!).
 */
function AnimatedHabitCardInner({
  habit,
  isDone,
  motionState,
  waveIndex,
  flipNonce,
  flipFromY,
  isFutureDay,
  isExpanded,
  stepState,
  palette,
  onToggleHabit,
  onToggleExpand,
  onToggleStep,
}: AnimatedHabitCardProps) {
  // Initialize Animated.Values to exact Frame-0 start state so freshly mounted cards never flash
  const [scale] = useState(
    () =>
      new Animated.Value(
        motionState === 'entering'
          ? 0.95
          : motionState === 'arrivedDone'
          ? 0.97
          : motionState === 'returning'
          ? 1.032
          : 1
      )
  );
  const [translateY] = useState(
    () =>
      new Animated.Value(
        motionState === 'entering'
          ? 16
          : motionState === 'arrivedDone'
          ? -14
          : motionState === 'returning'
          ? 32
          : 0
      )
  );
  const [opacity] = useState(
    () =>
      new Animated.Value(
        motionState === 'entering'
          ? 0
          : motionState === 'arrivedDone'
          ? 0.25
          : motionState === 'returning'
          ? 0.9
          : 1
      )
  );

  const lastFlipNonceRef = useRef(flipNonce);

  // Primary card motion: completing | arrivedDone | unchecking | returning | entering | idle
  useEffect(() => {
    scale.stopAnimation();
    translateY.stopAnimation();
    opacity.stopAnimation();

    if (motionState === 'completing') {
      // Phase 1: Instant focus pop (85ms) -> Phase 2: Glide smoothly DOWN behind cards below (165ms)
      Animated.sequence([
        Animated.parallel([
          Animated.timing(scale, {
            toValue: 1.016,
            duration: 85,
            easing: APPLE_EASE,
            useNativeDriver: true,
          }),
          Animated.timing(translateY, {
            toValue: 0,
            duration: 85,
            useNativeDriver: true,
          }),
          Animated.timing(opacity, {
            toValue: 1,
            duration: 80,
            useNativeDriver: true,
          }),
        ]),
        Animated.parallel([
          Animated.timing(scale, {
            toValue: 0.965,
            duration: 165,
            easing: APPLE_EASE,
            useNativeDriver: true,
          }),
          Animated.timing(translateY, {
            toValue: 36,
            duration: 165,
            easing: APPLE_EASE,
            useNativeDriver: true,
          }),
          Animated.timing(opacity, {
            toValue: 0.2,
            duration: 165,
            useNativeDriver: true,
          }),
        ]),
      ]).start();
    } else if (motionState === 'arrivedDone') {
      // Settle smoothly into Yapılanlar from slightly above
      translateY.setValue(-14);
      scale.setValue(0.97);
      opacity.setValue(0.25);
      Animated.parallel([
        Animated.timing(translateY, {
          toValue: 0,
          duration: 210,
          easing: APPLE_EASE,
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 1,
          duration: 210,
          easing: APPLE_EASE,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 190,
          useNativeDriver: true,
        }),
      ]).start();
    } else if (motionState === 'unchecking') {
      // Lift IN FRONT of the list & glide smoothly UPWARD over the other items
      Animated.parallel([
        Animated.timing(scale, {
          toValue: 1.032,
          duration: 145,
          easing: APPLE_EASE,
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: -36,
          duration: 145,
          easing: APPLE_EASE,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.92,
          duration: 135,
          useNativeDriver: true,
        }),
      ]).start();
    } else if (motionState === 'returning') {
      // Arriving back in Yapılacaklar OVER THE FRONT: glide from below & settle smoothly
      translateY.setValue(32);
      scale.setValue(1.032);
      opacity.setValue(0.9);
      Animated.parallel([
        Animated.timing(translateY, {
          toValue: 0,
          duration: 225,
          easing: APPLE_EASE,
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 1,
          duration: 225,
          easing: APPLE_EASE,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 185,
          useNativeDriver: true,
        }),
      ]).start();
    } else if (motionState === 'entering') {
      // Newly added via '+' modal: smooth bottom-up fade + gentle pop-in
      translateY.setValue(16);
      scale.setValue(0.95);
      opacity.setValue(0);
      Animated.parallel([
        Animated.timing(translateY, {
          toValue: 0,
          duration: 280,
          easing: APPLE_EASE,
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.timing(scale, {
            toValue: 1.016,
            duration: 185,
            easing: APPLE_EASE,
            useNativeDriver: true,
          }),
          Animated.timing(scale, {
            toValue: 1,
            duration: 135,
            easing: APPLE_EASE,
            useNativeDriver: true,
          }),
        ]),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      // Idle or cancelled mid-flight: spring straight back into place
      Animated.parallel([
        Animated.timing(scale, {
          toValue: 1,
          duration: 160,
          easing: APPLE_EASE,
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: 0,
          duration: 160,
          easing: APPLE_EASE,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 145,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [motionState, scale, translateY, opacity]);

  // Pure native-driver FLIP sibling glide: useLayoutEffect sets translateY SYNCHRONOUSLY
  // before Android/iOS paints the new layout -> ZERO 1-frame teleport/snap!
  useLayoutEffect(() => {
    if (flipNonce === lastFlipNonceRef.current) return;
    lastFlipNonceRef.current = flipNonce;
    if (flipFromY === 0 || motionState !== 'idle') return;

    translateY.stopAnimation();
    translateY.setValue(flipFromY);
    Animated.timing(translateY, {
      toValue: 0,
      duration: 210,
      easing: APPLE_EASE,
      useNativeDriver: true,
    }).start();
  }, [flipNonce, flipFromY, motionState, translateY]);

  // Sibling wave ripple when a completed card above passes BEHIND this card
  useEffect(() => {
    if (waveIndex < 0 || motionState !== 'idle') return;
    const delay = 85 + waveIndex * 28;
    const anim = Animated.sequence([
      Animated.delay(delay),
      Animated.parallel([
        Animated.sequence([
          Animated.timing(scale, {
            toValue: 1.012,
            duration: 95,
            easing: APPLE_EASE,
            useNativeDriver: true,
          }),
          Animated.timing(scale, {
            toValue: 1,
            duration: 130,
            easing: APPLE_EASE,
            useNativeDriver: true,
          }),
        ]),
        Animated.sequence([
          Animated.timing(translateY, {
            toValue: -3.5,
            duration: 95,
            easing: APPLE_EASE,
            useNativeDriver: true,
          }),
          Animated.timing(translateY, {
            toValue: 0,
            duration: 130,
            easing: APPLE_EASE,
            useNativeDriver: true,
          }),
        ]),
      ]),
    ]);
    anim.start();
    return () => anim.stop();
  }, [waveIndex, motionState, scale, translateY]);

  const isRoutine = habit.type === 'routine' && Array.isArray(habit.steps);
  const freq = getHabitFrequency(habit);
  const intervalDays = getHabitIntervalDays(habit);
  const isCompleting = motionState === 'completing';
  const isUnchecking = motionState === 'unchecking';
  const isReturning = motionState === 'returning';
  const isElevatedFront = isUnchecking || isReturning;
  const visualDone = (isDone && !isUnchecking) || isCompleting;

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
      style={[
        styles.habitCard,
        {
          backgroundColor: isCompleting
            ? palette.emeraldBg
            : isDone && !isUnchecking
            ? palette.mode === 'dark'
              ? 'rgba(52, 211, 153, 0.07)'
              : 'rgba(5, 150, 105, 0.045)'
            : palette.surface,
          borderColor: isCompleting
            ? palette.emerald
            : isElevatedFront
            ? palette.blue
            : isDone
            ? palette.emeraldBorder
            : palette.border,
          zIndex: isElevatedFront ? 30 : isCompleting ? 1 : 6,
          opacity,
          transform: [{ translateY }, { scale }],
        },
        isElevatedFront && styles.frontFloatingShadow,
      ]}
    >
      <View style={styles.habitRow}>
        <Pressable
          disabled={isFutureDay}
          onPress={() => onToggleHabit(habit.id, isDone)}
          hitSlop={8}
          style={styles.checkPressArea}
        >
          <AnimatedCheckCircle
            checked={visualDone}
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
              { color: visualDone ? palette.mutedLight : palette.ink },
              visualDone && styles.strikeText,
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
  frontFloatingShadow: {
    // Keep shadow iOS/Web only — dynamic Android elevation changes trigger expensive shadow rebuilds mid-flight
    ...Platform.select({
      ios: {
        shadowColor: '#0B63E5',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.2,
        shadowRadius: 14,
      },
      default: {},
    }),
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
