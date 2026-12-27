import React, {
  startTransition,
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import { AppText as Text } from '@/components/AppText';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import Reanimated, {
  Easing as ReanimatedEasing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  AnimatedHabitCard,
  HABIT_LAYOUT_TRANSITION,
} from '@/components/AnimatedHabitCard';
import { SoftEnterView } from '@/components/SoftEnterView';
import { SoftSegmentedControl } from '@/components/SoftSegmentedControl';
import { type ChainViewMode, SpiralChainView } from '@/components/SpiralChainView';
import { useFocusedStore } from '@/hooks/useFocusedStore';
import { type AppContextValue, useModalStore } from '@/store/AppContext';
import { getCardShadow, type ThemePalette } from '@/theme/colors';
import { FONTS } from '@/theme/typography';
import type { GoalItem, GoalPeriod, HabitItem } from '@/types/app';
import { computeChainStats } from '@/utils/chainStats';
import {
  addDays,
  DAYS_FULL_TR,
  DAYS_SHORT_TR,
  diffDays,
  formatDayMonthTR,
  getWeekOfYear,
  MONTHS_TR,
  parseDateKey,
  toDateKey,
} from '@/utils/dates';
import {
  lockTabPagerDuringVerticalScroll,
  unlockTabPagerAfterVerticalScroll,
} from '@/utils/pagerLock';
import { getHabitsForDate } from '@/utils/habitVisibility';
const CHAIN_APPLE_EASE = ReanimatedEasing.bezier(0.22, 1, 0.36, 1);

const MODE_ORDER: Record<ChainViewMode, number> = { weekly: 0, monthly: 1, yearly: 2 };
const GOAL_ORDER: Record<GoalPeriod, number> = { weekly: 0, monthly: 1, yearly: 2 };

const CHAIN_MODE_OPTIONS = [
  { id: 'weekly' as const, label: 'Haftalık' },
  { id: 'monthly' as const, label: 'Aylık' },
  { id: 'yearly' as const, label: 'Yıllık' },
];

const GOAL_PERIOD_OPTIONS = [
  { id: 'weekly' as const, label: 'Haftalık' },
  { id: 'monthly' as const, label: 'Aylık' },
  { id: 'yearly' as const, label: 'Yıllık' },
];

const HabitsScreenContent = React.memo(function HabitsScreenContent({
  store,
}: {
  store: AppContextValue;
}) {
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const {
    state,
    palette,
    todayKey: storeTodayKey,
    lastAddedId,
    toggleHabitCompletion,
    toggleRoutineStep,
    toggleFreezeDate,
    incrementGoal,
    resetGoal,
    resetGoalsByPeriod,
    deleteGoal,
  } = store;
  const { setActiveModal, openHabitModal } = useModalStore();
  const openGoalModal = useCallback(() => setActiveModal('goal'), [setActiveModal]);

  // Default: Haftalık (Weekly) chain view — pre-warm Monthly & Yearly SVGs in idle time
  // so switching Haftalık <-> Aylık <-> Yıllık destroys/creates 0 native RNSVG views!
  const [chainMode, setChainMode] = useState<ChainViewMode>('weekly');
  const [prewarmStage, setPrewarmStage] = useState(0);
  const [selectedDayOffset, setSelectedDayOffset] = useState(0);
  const [expandedRoutineId, setExpandedRoutineId] = useState<string | null>(null);

  useEffect(() => {
    const t1 = setTimeout(() => setPrewarmStage((s) => (s < 1 ? 1 : s)), 450);
    const t2 = setTimeout(() => setPrewarmStage((s) => (s < 2 ? 2 : s)), 900);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  // 100% UI-thread Reanimated v4 transitions for Day Swipe and Chain Pull/Tug
  const daySlideX = useSharedValue(0);
  const dayOpacity = useSharedValue(1);
  const chainPullX = useSharedValue(0);
  const chainPullScale = useSharedValue(1);
  const chainPullOpacity = useSharedValue(1);

  const daySlideStyle = useAnimatedStyle(() => ({
    opacity: dayOpacity.value,
    transform: [{ translateX: daySlideX.value }],
  }));

  const chainPullStyle = useAnimatedStyle(() => ({
    width: '100%',
    opacity: chainPullOpacity.value,
    transform: [
      { translateX: chainPullX.value },
      { scale: chainPullScale.value },
    ],
  }));

  const triggerDaySlide = useCallback(
    (dir: -1 | 1) => {
      daySlideX.set(dir * 42);
      dayOpacity.set(0.22);
      daySlideX.set(withTiming(0, { duration: 260, easing: CHAIN_APPLE_EASE }));
      dayOpacity.set(withTiming(1, { duration: 210 }));
    },
    [daySlideX, dayOpacity]
  );

  const triggerChainPull = useCallback(
    (dir: -1 | 1, modeForPull: ChainViewMode) => {
      const isSpiral = modeForPull !== 'weekly';
      chainPullX.set(dir * (isSpiral ? 32 : 54));
      chainPullScale.set(isSpiral ? 0.975 : 0.988);
      chainPullOpacity.set(0.35);

      chainPullX.set(withTiming(0, { duration: 240, easing: CHAIN_APPLE_EASE }));
      chainPullScale.set(withTiming(1, { duration: 240, easing: CHAIN_APPLE_EASE }));
      chainPullOpacity.set(withTiming(1, { duration: 200 }));
    },
    [chainPullX, chainPullScale, chainPullOpacity]
  );

  const goDayBy = useCallback(
    (delta: number) => {
      if (delta === 0) return;
      triggerDaySlide(delta > 0 ? 1 : -1);
      setSelectedDayOffset((p) => p + delta);
    },
    [triggerDaySlide]
  );

  const jumpToToday = useCallback(() => {
    setSelectedDayOffset((prev) => {
      if (prev !== 0) {
        const dir: -1 | 1 = prev > 0 ? -1 : 1;
        triggerDaySlide(dir);
        triggerChainPull(dir, chainMode);
      }
      return 0;
    });
  }, [triggerDaySlide, triggerChainPull, chainMode]);
  const today = useMemo(() => parseDateKey(storeTodayKey), [storeTodayKey]);
  const selectedDate = useMemo(
    () => addDays(today, selectedDayOffset),
    [today, selectedDayOffset]
  );
  const selectedKey = toDateKey(selectedDate);
  const prevDate = useMemo(() => addDays(selectedDate, -1), [selectedDate]);
  const nextDate = useMemo(() => addDays(selectedDate, 1), [selectedDate]);
  const isFutureDay = selectedDayOffset > 0;

  const isSelectedFrozen = Boolean(state.freezeDates?.includes(selectedKey));
  const selectedMonthPrefix = selectedKey.slice(0, 7);
  const usedFreezesInMonth = useMemo(
    () =>
      (state.freezeDates ?? []).filter((d) => d.startsWith(selectedMonthPrefix)).length,
    [state.freezeDates, selectedMonthPrefix]
  );
  const remainingFreezesInMonth = Math.max(0, 2 - usedFreezesInMonth);

  const handleToggleFreeze = useCallback(() => {
    const res = toggleFreezeDate(selectedKey);
    if (!res.ok && res.reason) {
      Alert.alert('Mola Hakkı', res.reason);
    }
  }, [toggleFreezeDate, selectedKey]);

  const deferredCompletions = useDeferredValue(state.completions);
  const deferredHabits = useDeferredValue(state.habits);

  // Fire chain mode-switch pull synchronously AFTER the new mode commits (useLayoutEffect)
  // so the old mode (e.g. Haftalık) NEVER re-animates before Aylık/Yıllık appears!
  const pendingModePullRef = useRef<{ dir: -1 | 1; mode: ChainViewMode } | null>(null);
  useLayoutEffect(() => {
    const pending = pendingModePullRef.current;
    if (!pending) return;
    pendingModePullRef.current = null;
    triggerChainPull(pending.dir, pending.mode);
  }, [chainMode, triggerChainPull]);

  const stats = useMemo(
    () =>
      computeChainStats(
        deferredCompletions,
        deferredHabits,
        'all',
        state.installedAt,
        state.freezeDates
      ),
    [deferredCompletions, deferredHabits, state.installedAt, state.freezeDates]
  );

  const { todoHabits, doneHabits } = useMemo(
    () => getHabitsForDate(selectedKey, state.habits, state.completions),
    [selectedKey, state.habits, state.completions]
  );

  const cardShadow = useMemo(() => getCardShadow(palette.mode), [palette.mode]);
  const visibleTotalCount = todoHabits.length + doneHabits.length;

  const weekOfYear = getWeekOfYear(selectedDate);
  const dayTitle =
    selectedDayOffset === 0
      ? 'Bugün'
      : selectedDayOffset === -1
      ? 'Dün'
      : selectedDayOffset === 1
      ? 'Yarın'
      : formatDayMonthTR(selectedDate);

  const chainNavCenterLabel =
    chainMode === 'weekly'
      ? `${MONTHS_TR[selectedDate.getMonth()]} · ${weekOfYear}. Hafta`
      : chainMode === 'monthly'
      ? `${MONTHS_TR[selectedDate.getMonth()]} ${selectedDate.getFullYear()}`
      : `${selectedDate.getFullYear()}`;

  const stepChainPeriod = useCallback(
    (dir: -1 | 1) => {
      triggerChainPull(dir, chainMode);
      triggerDaySlide(dir);
      if (chainMode === 'weekly') {
        setSelectedDayOffset((p) => p + dir * 7);
      } else if (chainMode === 'monthly') {
        const nextMonthDate = new Date(
          selectedDate.getFullYear(),
          selectedDate.getMonth() + dir,
          Math.min(selectedDate.getDate(), 28)
        );
        setSelectedDayOffset(diffDays(nextMonthDate, today));
      } else {
        const nextYearDate = new Date(
          selectedDate.getFullYear() + dir,
          selectedDate.getMonth(),
          Math.min(selectedDate.getDate(), 28)
        );
        setSelectedDayOffset(diffDays(nextYearDate, today));
      }
    },
    [chainMode, selectedDate, today, triggerChainPull, triggerDaySlide]
  );

  // Native RNGH swipe ONLY on the Chain period nav bar (< Önceki | ... | Sonraki >)
  // Overrides Android ViewPager2 cleanly once horizontal movement crosses 14px
  const chainNavGesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-14, 14])
        .failOffsetY([-18, 18])
        .onEnd((e) => {
          'worklet';
          if (e.translationX < -28 || e.velocityX < -350) {
            runOnJS(stepChainPeriod)(1);
          } else if (e.translationX > 28 || e.velocityX > 350) {
            runOnJS(stepChainPeriod)(-1);
          }
        }),
    [stepChainPeriod]
  );

  const stepChainMode = useCallback((dir: -1 | 1) => {
    const order: ChainViewMode[] = ['weekly', 'monthly', 'yearly'];
    setChainMode((prev) => {
      const idx = order.indexOf(prev);
      const nextIdx = Math.max(0, Math.min(order.length - 1, idx + dir));
      if (nextIdx === idx) return prev;
      const next = order[nextIdx];
      if (Platform.OS !== 'web') {
        Haptics.selectionAsync().catch(() => {});
      }
      pendingModePullRef.current = { dir, mode: next };
      return next;
    });
  }, []);

  // Scoped swipe inside the chain visualization card:
  // - Interior swipe cycles Haftalık <-> Aylık <-> Yıllık without moving the outer PagerView
  // - Screen-edge swipe (within 32px of right/left edge) passes directly to PagerView to switch tabs!
  const chainViewportGesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-14, 14])
        .failOffsetY([-18, 18])
        .onTouchesDown((e, manager) => {
          'worklet';
          const touch = e.allTouches[0];
          if (touch) {
            const x = touch.absoluteX;
            if (x <= 32 || x >= screenWidth - 32) {
              manager.fail();
              return;
            }
          }
          runOnJS(lockTabPagerDuringVerticalScroll)();
        })
        .onEnd((e) => {
          'worklet';
          if (e.translationX < -28 || e.velocityX < -320) {
            runOnJS(stepChainMode)(1);
          } else if (e.translationX > 28 || e.velocityX > 320) {
            runOnJS(stepChainMode)(-1);
          }
        })
        .onFinalize(() => {
          'worklet';
          runOnJS(unlockTabPagerAfterVerticalScroll)();
        }),
    [screenWidth, stepChainMode]
  );

  // Native RNGH swipe ONLY on the Day nav bar (< Önceki | Bugün | Sonraki >); rest of screen swipes tabs via PagerView
  const dayNavGesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-14, 14])
        .failOffsetY([-18, 18])
        .onEnd((e) => {
          'worklet';
          if (e.translationX < -28 || e.velocityX < -350) {
            runOnJS(goDayBy)(1);
          } else if (e.translationX > 28 || e.velocityX > 350) {
            runOnJS(goDayBy)(-1);
          }
        }),
    [goDayBy]
  );

  const handleSelectSpiralDate = useCallback(
    (dateKey: string) => {
      const clicked = parseDateKey(dateKey);
      const nextOffset = diffDays(clicked, today);
      setSelectedDayOffset((prev) => {
        if (nextOffset !== prev) {
          triggerDaySlide(nextOffset > prev ? 1 : -1);
        }
        return nextOffset;
      });
    },
    [today, triggerDaySlide]
  );

  const handleToggleRoutineExpand = useCallback((habitId: string) => {
    setExpandedRoutineId((prev) => (prev === habitId ? null : habitId));
  }, []);

  const handleHabitCardToggle = useCallback(
    (habitId: string) => {
      startTransition(() => {
        toggleHabitCompletion(selectedKey, habitId);
      });
    },
    [toggleHabitCompletion, selectedKey]
  );

  const handleHabitStepToggle = useCallback(
    (habitId: string, stepIndex: number) => {
      startTransition(() => {
        toggleRoutineStep(selectedKey, habitId, stepIndex);
      });
    },
    [toggleRoutineStep, selectedKey]
  );

  const renderHabitRow = (habit: HabitItem, isDone: boolean) => {
    const stepState = state.routineStepState[selectedKey]?.[habit.id];

    return (
      <AnimatedHabitCard
        key={habit.id}
        habit={habit}
        isDone={isDone}
        isNew={habit.id === lastAddedId}
        isFutureDay={isFutureDay}
        isExpanded={expandedRoutineId === habit.id}
        stepState={stepState}
        palette={palette}
        onToggleHabit={handleHabitCardToggle}
        onLongPressHabit={openHabitModal}
        onToggleExpand={handleToggleRoutineExpand}
        onToggleStep={handleHabitStepToggle}
      />
    );
  };

  return (
    <LinearGradient
      colors={[palette.bgGradientTop, palette.bg, palette.bgGradientBottom]}
      style={styles.screen}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        directionalLockEnabled
        nestedScrollEnabled
        onScrollBeginDrag={lockTabPagerDuringVerticalScroll}
        onScrollEndDrag={unlockTabPagerAfterVerticalScroll}
        onMomentumScrollEnd={unlockTabPagerAfterVerticalScroll}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: Math.max(insets.top, 12) + 12,
            paddingBottom: Math.max(insets.bottom, 12) + 79,
          },
        ]}
      >
        {/* Clean Minimal Header (No top filter pills!) */}
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.screenTitle, { color: palette.ink }]}>Zinciri Kırma</Text>
            <Text style={[styles.screenSubtitle, { color: palette.muted }]}>
              {formatDayMonthTR(today)} {DAYS_FULL_TR[today.getDay()]} · {getWeekOfYear(today)}. Hafta
            </Text>
          </View>
          <View
            style={[
              styles.streakBadge,
              { backgroundColor: palette.emeraldBg, borderColor: palette.border },
            ]}
          >
            <Ionicons name="flame" size={14} color={palette.emerald} />
            <Text style={[styles.streakBadgeText, { color: palette.emerald }]}>
              {stats.streak} gün
            </Text>
          </View>
        </View>

        {/* SPIRAL CHAIN CARD: Weekly (default) / Monthly / Yearly */}
        <View
          style={[
            styles.card,
            cardShadow,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <SoftSegmentedControl
            options={CHAIN_MODE_OPTIONS}
            value={chainMode}
            onChange={(next) => {
              const dir: -1 | 1 = MODE_ORDER[next] >= MODE_ORDER[chainMode] ? 1 : -1;
              pendingModePullRef.current = { dir, mode: next };
              setChainMode(next);
            }}
            style={styles.modeTabsWrap}
          />

          <GestureDetector gesture={chainViewportGesture}>
          <View style={styles.chainViewport}>
            <Reanimated.View
              renderToHardwareTextureAndroid
              style={chainPullStyle}
            >
              <View style={chainMode !== 'weekly' && styles.hiddenChain}>
                <SpiralChainView
                  mode="weekly"
                  anchorDate={selectedDate}
                  completions={deferredCompletions}
                  habits={deferredHabits}
                  selectedDateKey={selectedKey}
                  todayKey={storeTodayKey}
                  installedAt={state.installedAt}
                  freezeDates={state.freezeDates}
                  score={stats.score}
                  centerLabel={`${MONTHS_TR[selectedDate.getMonth()].toUpperCase()} ${weekOfYear}.H`}
                  onSelectDateKey={handleSelectSpiralDate}
                />
              </View>
              {(prewarmStage >= 1 || chainMode === 'monthly') && (
                <View style={chainMode !== 'monthly' && styles.hiddenChain}>
                  <SpiralChainView
                    mode="monthly"
                    anchorDate={selectedDate}
                    completions={deferredCompletions}
                    habits={deferredHabits}
                    selectedDateKey={selectedKey}
                    todayKey={storeTodayKey}
                    installedAt={state.installedAt}
                    freezeDates={state.freezeDates}
                    score={stats.score}
                    centerLabel={`${MONTHS_TR[selectedDate.getMonth()].toUpperCase()} ${selectedDate.getFullYear()}`}
                    onSelectDateKey={handleSelectSpiralDate}
                  />
                </View>
              )}
              {(prewarmStage >= 2 || chainMode === 'yearly') && (
                <View style={chainMode !== 'yearly' && styles.hiddenChain}>
                  <SpiralChainView
                    mode="yearly"
                    anchorDate={selectedDate}
                    completions={deferredCompletions}
                    habits={deferredHabits}
                    selectedDateKey={selectedKey}
                    todayKey={storeTodayKey}
                    installedAt={state.installedAt}
                    freezeDates={state.freezeDates}
                    score={stats.score}
                    centerLabel={`${selectedDate.getFullYear()} ZİNCİRİM`}
                    onSelectDateKey={handleSelectSpiralDate}
                  />
                </View>
              )}
            </Reanimated.View>
          </View>
          </GestureDetector>
        </View>

        {/* FULL-WIDTH PREV / NEXT CHAIN PERIOD NAVIGATION BAR (One-Handed UX + native scoped swipe) */}
        <GestureDetector gesture={chainNavGesture}>
          <View
            style={[
              styles.bottomNavBar,
              cardShadow,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
          <Pressable
            onPress={() => stepChainPeriod(-1)}
            style={({ pressed }) => [
              styles.bottomNavBtn,
              {
                backgroundColor: palette.surfaceSoft,
                borderColor: palette.borderSoft,
              },
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="chevron-back" size={16} color={palette.inkSecondary} />
            <Text style={[styles.bottomNavBtnText, { color: palette.inkSecondary }]}>
              Önceki
            </Text>
          </Pressable>

          <Pressable
            onPress={jumpToToday}
            style={styles.bottomNavCenter}
          >
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.1}
              style={[styles.bottomNavTitle, { color: palette.ink }]}
            >
              {chainNavCenterLabel}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => stepChainPeriod(1)}
            style={({ pressed }) => [
              styles.bottomNavBtn,
              {
                backgroundColor: palette.surfaceSoft,
                borderColor: palette.borderSoft,
              },
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.bottomNavBtnText, { color: palette.inkSecondary }]}>
              Sonraki
            </Text>
            <Ionicons name="chevron-forward" size={16} color={palette.inkSecondary} />
          </Pressable>
        </View>
        </GestureDetector>

        {/* DAY VIEW: Prev / Selected / Next (native swipe scoped to nav bar so rest of screen swipes tabs) */}
        <View
          style={[
            styles.card,
            cardShadow,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <GestureDetector gesture={dayNavGesture}>
            <View style={styles.dayNavRow}>
            <Pressable
              onPress={() => goDayBy(-1)}
              style={[
                styles.dayNavBtn,
                {
                  backgroundColor: palette.surfaceSoft,
                  borderColor: palette.borderSoft,
                },
              ]}
            >
              <Ionicons name="chevron-back" size={14} color={palette.inkSecondary} />
              <Text style={[styles.dayNavText, { color: palette.inkSecondary }]}>
                {prevDate.getDate()} {DAYS_SHORT_TR[prevDate.getDay()]}
              </Text>
            </Pressable>

            <View style={styles.dayCenter}>
              <Text
                maxFontSizeMultiplier={1.1}
                style={[styles.dayCenterTitle, { color: palette.ink }]}
              >
                {dayTitle}
              </Text>
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1.1}
                style={[
                  styles.dayCenterSub,
                  {
                    color:
                      todoHabits.length === 0 && visibleTotalCount > 0
                        ? palette.emerald
                        : palette.blue,
                  },
                ]}
              >
                {formatDayMonthTR(selectedDate)} · {doneHabits.length}/{visibleTotalCount}
              </Text>
            </View>

            <Pressable
              onPress={() => goDayBy(1)}
              style={[
                styles.dayNavBtn,
                {
                  backgroundColor: palette.surfaceSoft,
                  borderColor: palette.borderSoft,
                },
              ]}
            >
              <Text style={[styles.dayNavText, { color: palette.inkSecondary }]}>
                {nextDate.getDate()} {DAYS_SHORT_TR[nextDate.getDay()]}
              </Text>
              <Ionicons name="chevron-forward" size={14} color={palette.inkSecondary} />
            </Pressable>
            </View>
          </GestureDetector>

          <View style={styles.dayActionChipsRow}>
            {selectedDayOffset !== 0 && (
              <Pressable
                onPress={jumpToToday}
                style={[styles.todayChip, { backgroundColor: palette.blueSoft }]}
              >
                <Text style={[styles.todayChipText, { color: palette.blue }]}>Bugüne Dön</Text>
              </Pressable>
            )}
            {!isFutureDay && (isSelectedFrozen || (visibleTotalCount > 0 && todoHabits.length > 0)) && (
              <Pressable
                onPress={handleToggleFreeze}
                style={({ pressed }) => [
                  styles.freezeChip,
                  {
                    backgroundColor: isSelectedFrozen
                      ? 'rgba(6, 182, 212, 0.16)'
                      : palette.surfaceSoft,
                    borderColor: isSelectedFrozen
                      ? '#06B6D4'
                      : palette.borderSoft,
                  },
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons
                  name="snow-outline"
                  size={12}
                  color={isSelectedFrozen ? '#0891B2' : palette.muted}
                />
                <Text
                  style={[
                    styles.freezeChipText,
                    { color: isSelectedFrozen ? '#0891B2' : palette.inkSecondary },
                  ]}
                >
                  {isSelectedFrozen
                    ? 'Mola Günü Aktif'
                    : `Mola (${remainingFreezesInMonth}/2)`}
                </Text>
              </Pressable>
            )}
          </View>

          {/* Directional sliding container for Yapılacaklar & Yapılanlar */}
          <View style={styles.slideViewport}>
            <Reanimated.View style={daySlideStyle}>
              {/* Yapılacaklar */}
              <View style={styles.sectionHeaderRow}>
                <Text style={[styles.sectionLabel, { color: palette.muted }]}>
                  {isFutureDay ? 'PLANLANANLAR' : 'YAPILACAKLAR'} ({todoHabits.length})
                </Text>
                <Text style={[styles.swipeHint, { color: palette.mutedLight }]}>
                  Basılı tut: Düzenle
                </Text>
              </View>

              {state.habits.length === 0 ? (
                <View style={[styles.allDoneBanner, { backgroundColor: palette.surfaceSoft }]}>
                  <Ionicons name="add-circle-outline" size={17} color={palette.blue} />
                  <Text style={[styles.allDoneText, { color: palette.muted }]}>
                    Henüz alışkanlık yok. Ortadaki + ile ilk halkayı ekle
                  </Text>
                </View>
              ) : (
                /* Unified single parent container so toggled cards NEVER unmount/remount —
                   Reanimated LinearTransition glides them smoothly on the UI thread at 120fps! */
                <View style={styles.listGap}>
                  {todoHabits.length === 0 && (
                    <Reanimated.View
                      key="__all_done_banner__"
                      layout={HABIT_LAYOUT_TRANSITION}
                      style={[styles.allDoneBanner, { backgroundColor: palette.emeraldBg }]}
                    >
                      <Ionicons name="checkmark-circle" size={17} color={palette.emerald} />
                      <Text style={[styles.allDoneText, { color: palette.emerald }]}>
                        Harika! Bu günün tüm halkaları tamamlandı
                      </Text>
                    </Reanimated.View>
                  )}

                  {todoHabits.map((h) => renderHabitRow(h, false))}

                  {doneHabits.length > 0 && (
                    <Reanimated.View
                      key="__done_divider__"
                      layout={HABIT_LAYOUT_TRANSITION}
                      style={[styles.doneSection, { borderTopColor: palette.borderSoft }]}
                    >
                      <Text style={[styles.sectionLabel, { color: palette.muted }]}>
                        YAPILANLAR ({doneHabits.length})
                      </Text>
                    </Reanimated.View>
                  )}

                  {doneHabits.map((h) => renderHabitRow(h, true))}
                </View>
              )}
            </Reanimated.View>
          </View>
        </View>

        {/* RESETTABLE WEEKLY / MONTHLY / YEARLY GOALS (isolated memo — habit animations never re-render it) */}
        <GoalsCard
          goals={state.goals}
          palette={palette}
          cardShadow={cardShadow}
          lastAddedId={lastAddedId}
          incrementGoal={incrementGoal}
          resetGoal={resetGoal}
          resetGoalsByPeriod={resetGoalsByPeriod}
          deleteGoal={deleteGoal}
          onAddGoal={openGoalModal}
        />
      </ScrollView>
    </LinearGradient>
  );
});

interface GoalsCardProps {
  goals: GoalItem[];
  palette: ThemePalette;
  cardShadow: ReturnType<typeof getCardShadow>;
  lastAddedId: string | null;
  incrementGoal: (goalId: string) => void;
  resetGoal: (goalId: string) => void;
  resetGoalsByPeriod: (period: GoalPeriod) => void;
  deleteGoal: (goalId: string) => void;
  onAddGoal: () => void;
}

const GoalsCard = React.memo(function GoalsCard({
  goals,
  palette,
  cardShadow,
  lastAddedId,
  incrementGoal,
  resetGoal,
  resetGoalsByPeriod,
  deleteGoal,
  onAddGoal,
}: GoalsCardProps) {
  const [goalPeriod, setGoalPeriod] = useState<GoalPeriod>('weekly');
  const goalSlideX = useSharedValue(0);
  const goalOpacity = useSharedValue(1);

  const goalSlideStyle = useAnimatedStyle(() => ({
    opacity: goalOpacity.value,
    transform: [{ translateX: goalSlideX.value }],
  }));

  const triggerGoalSlide = useCallback(
    (dir: -1 | 1) => {
      goalSlideX.set(dir * 36);
      goalOpacity.set(0.18);
      goalSlideX.set(withTiming(0, { duration: 250, easing: CHAIN_APPLE_EASE }));
      goalOpacity.set(withTiming(1, { duration: 200 }));
    },
    [goalSlideX, goalOpacity]
  );

  const filteredGoals = useMemo(
    () => goals.filter((g) => g.period === goalPeriod),
    [goals, goalPeriod]
  );
  const hasAnyGoalProgress = useMemo(
    () => filteredGoals.some((g) => g.current > 0),
    [filteredGoals]
  );

  return (
    <View
      style={[
        styles.card,
        cardShadow,
        { backgroundColor: palette.surface, borderColor: palette.border },
      ]}
    >
      <View style={styles.goalsHeader}>
        <Text style={[styles.cardTitle, { color: palette.ink }]}>Hedefler</Text>
        <View style={styles.goalsHeaderActions}>
          {hasAnyGoalProgress && (
            <Pressable
              onPress={() => resetGoalsByPeriod(goalPeriod)}
              style={[styles.resetPeriodChip, { backgroundColor: palette.surfaceSoft }]}
            >
              <Ionicons name="refresh-outline" size={13} color={palette.muted} />
              <Text style={[styles.resetPeriodText, { color: palette.muted }]}>
                Sıfırla
              </Text>
            </Pressable>
          )}
          <Pressable onPress={onAddGoal}>
            <Text style={[styles.linkAction, { color: palette.blue }]}>+ Ekle</Text>
          </Pressable>
        </View>
      </View>

      <SoftSegmentedControl
        options={GOAL_PERIOD_OPTIONS}
        value={goalPeriod}
        onChange={(next) => {
          const dir: -1 | 1 = GOAL_ORDER[next] >= GOAL_ORDER[goalPeriod] ? 1 : -1;
          triggerGoalSlide(dir);
          setGoalPeriod(next);
        }}
        style={styles.goalTabsWrap}
      />

      <View style={styles.slideViewport}>
        <Reanimated.View style={goalSlideStyle}>
          {filteredGoals.length === 0 ? (
            <Text style={[styles.emptyText, { color: palette.mutedLight }]}>
              Bu dönem için henüz hedef eklenmedi.
            </Text>
          ) : (
            <View style={styles.listGap}>
              {filteredGoals.map((goal) => {
                const pct = Math.min(100, Math.round((goal.current / goal.target) * 100));
                const isCompleted = goal.current >= goal.target;
                return (
                  <SoftEnterView
                    key={goal.id}
                    animate={goal.id === lastAddedId}
                    style={[
                      styles.goalCard,
                      {
                        backgroundColor: palette.surfaceTint,
                        borderColor: isCompleted ? palette.emeraldBorder : palette.border,
                      },
                    ]}
                  >
                    <View style={styles.goalTopRow}>
                      <Text style={[styles.goalTitle, { color: palette.ink }]}>
                        {goal.title}
                      </Text>
                      <View style={styles.goalRight}>
                        <Text
                          style={[
                            styles.goalProgressText,
                            { color: isCompleted ? palette.emerald : palette.blue },
                          ]}
                        >
                          {goal.current}/{goal.target} {goal.unit}
                        </Text>
                        {goal.current > 0 && (
                          <Pressable
                            accessibilityLabel="Hedefi sıfırla"
                            onPress={() => resetGoal(goal.id)}
                            style={[
                              styles.iconActionBtn,
                              { backgroundColor: palette.surfaceSoft },
                            ]}
                          >
                            <Ionicons name="refresh-outline" size={13} color={palette.muted} />
                          </Pressable>
                        )}
                        <Pressable
                          accessibilityLabel="Hedefi artır"
                          onPress={() => incrementGoal(goal.id)}
                          style={[
                            styles.iconActionBtn,
                            {
                              backgroundColor: isCompleted
                                ? palette.emeraldBg
                                : palette.blueSoft,
                            },
                          ]}
                        >
                          <Ionicons
                            name={isCompleted ? 'checkmark' : 'add'}
                            size={15}
                            color={isCompleted ? palette.emerald : palette.blue}
                          />
                        </Pressable>
                        <Pressable
                          accessibilityLabel="Hedefi sil"
                          hitSlop={6}
                          onPress={() =>
                            Alert.alert(
                              'Hedefi Sil',
                              `"${goal.title}" hedefini silmek istiyor musun?`,
                              [
                                { text: 'Vazgeç', style: 'cancel' },
                                {
                                  text: 'Sil',
                                  style: 'destructive',
                                  onPress: () => deleteGoal(goal.id),
                                },
                              ]
                            )
                          }
                          style={[
                            styles.iconActionBtn,
                            { backgroundColor: palette.surfaceSoft },
                          ]}
                        >
                          <Ionicons name="close" size={13} color={palette.mutedLight} />
                        </Pressable>
                      </View>
                    </View>
                    <View
                      style={[styles.progressTrack, { backgroundColor: palette.surfaceSoft }]}
                    >
                      <LinearGradient
                        colors={
                          isCompleted
                            ? [palette.emerald, palette.emerald]
                            : [palette.blueSky, palette.blue]
                        }
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={[styles.progressFill, { width: `${pct}%` }]}
                      />
                    </View>
                  </SoftEnterView>
                );
              })}
            </View>
          )}
        </Reanimated.View>
      </View>
    </View>
  );
});

export default function HabitsScreen() {
  const store = useFocusedStore(0);
  return <HabitsScreenContent store={store} />;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 16,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  screenTitle: {
    fontSize: 27,
    fontFamily: FONTS.pageTitle,
    letterSpacing: -0.5,
  },
  screenSubtitle: {
    fontSize: 13,
    fontFamily: FONTS.bodyMedium,
    marginTop: 2,
  },
  streakBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 99,
    borderWidth: 1,
  },
  streakBadgeText: {
    fontSize: 12,
    fontFamily: FONTS.bodyBold,
    fontVariant: ['tabular-nums'],
  },
  card: {
    borderRadius: 26,
    padding: 15,
    borderWidth: 1,
  },
  modeTabsWrap: {
    marginBottom: 4,
  },
  chainViewport: {
    width: '100%',
    overflow: 'hidden',
  },
  slideViewport: {
    width: '100%',
    overflow: 'hidden',
  },
  goalTabsWrap: {
    marginBottom: 12,
  },
  hiddenChain: {
    display: 'none',
  },
  modeTabBtn: {
    flex: 1,
    paddingVertical: 7,
    paddingHorizontal: 4,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeTabText: {
    fontSize: 11.5,
    fontFamily: FONTS.bodySemiBold,
    letterSpacing: -0.2,
  },
  bottomNavBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 18,
    padding: 6,
    borderWidth: 1,
    gap: 8,
  },
  bottomNavBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 8.5,
    borderRadius: 13,
    borderWidth: 1,
    minWidth: 78,
  },
  bottomNavBtnText: {
    fontSize: 12.5,
    fontFamily: FONTS.bodyBold,
    includeFontPadding: false,
  },
  bottomNavCenter: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  bottomNavTitle: {
    width: '100%',
    textAlign: 'center',
    fontSize: 13,
    fontFamily: FONTS.displayBold,
    includeFontPadding: false,
    letterSpacing: 0,
  },
  pressed: {
    opacity: 0.78,
  },
  dayNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    marginBottom: 12,
  },
  dayNavBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 8,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
    flexShrink: 0,
  },
  dayNavText: {
    fontSize: 11.5,
    fontFamily: FONTS.bodySemiBold,
    includeFontPadding: false,
    fontVariant: ['tabular-nums'],
  },
  dayCenter: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 2,
  },
  dayCenterTitle: {
    width: '100%',
    textAlign: 'center',
    fontSize: 15.5,
    fontFamily: FONTS.displayBold,
    includeFontPadding: false,
    letterSpacing: 0,
  },
  dayCenterSub: {
    width: '100%',
    textAlign: 'center',
    fontSize: 11,
    fontFamily: FONTS.bodyBold,
    includeFontPadding: false,
    marginTop: 1,
    fontVariant: ['tabular-nums'],
  },
  todayChip: {
    alignSelf: 'center',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 99,
    marginBottom: 10,
  },
  todayChipText: {
    fontSize: 11,
    fontFamily: FONTS.bodyBold,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    paddingHorizontal: 2,
  },
  sectionLabel: {
    fontSize: 12.5,
    fontFamily: FONTS.bodyBold,
    includeFontPadding: false,
    letterSpacing: 0.5,
  },
  swipeHint: {
    fontSize: 11,
    fontFamily: FONTS.bodySemiBold,
  },
  listGap: {
    gap: 8,
  },
  allDoneBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 16,
  },
  allDoneText: {
    fontSize: 13,
    fontFamily: FONTS.bodySemiBold,
  },
  doneSection: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  habitCard: {
    borderRadius: 18,
    borderWidth: 1,
  },
  habitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
  },
  checkPressArea: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  habitTextWrap: {
    flex: 1,
  },
  habitTitle: {
    fontSize: 14,
    fontFamily: FONTS.bodySemiBold,
  },
  strikeText: {
    textDecorationLine: 'line-through',
  },
  habitMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 3,
  },
  freqBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
  },
  freqBadgeText: {
    fontSize: 10,
    fontFamily: FONTS.bodyBold,
  },
  habitMeta: {
    fontSize: 11,
    fontFamily: FONTS.bodyMedium,
  },
  expandChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  expandChipText: {
    fontSize: 11,
    fontFamily: FONTS.bodyBold,
  },
  stepsList: {
    paddingHorizontal: 12,
    paddingBottom: 12,
    paddingTop: 6,
    borderTopWidth: 1,
    gap: 6,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 12,
  },
  stepBadge: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBadgeText: {
    fontSize: 11,
    fontFamily: FONTS.bodyBold,
  },
  stepLabel: {
    fontSize: 12,
    fontFamily: FONTS.bodyMedium,
  },
  goalsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 10,
  },
  goalsHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 0,
  },
  resetPeriodChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 99,
  },
  resetPeriodText: {
    fontSize: 11,
    fontFamily: FONTS.bodyBold,
  },
  cardTitle: {
    flex: 1,
    fontSize: 16,
    fontFamily: FONTS.displayBold,
    includeFontPadding: false,
    letterSpacing: 0,
    paddingRight: 6,
  },
  linkAction: {
    fontSize: 13,
    fontFamily: FONTS.bodyBold,
  },
  goalTabs: {
    flexDirection: 'row',
    borderRadius: 16,
    padding: 4,
    gap: 4,
    marginBottom: 12,
  },
  goalTabBtn: {
    flex: 1,
    paddingVertical: 7,
    paddingHorizontal: 4,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalTabText: {
    fontSize: 11.5,
    fontFamily: FONTS.bodySemiBold,
    letterSpacing: -0.2,
  },
  emptyText: {
    textAlign: 'center',
    fontSize: 12,
    paddingVertical: 10,
  },
  goalCard: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 12,
    gap: 8,
  },
  goalTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  goalTitle: {
    flex: 1,
    fontSize: 13,
    fontFamily: FONTS.bodySemiBold,
  },
  goalRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  goalProgressText: {
    fontSize: 12,
    fontFamily: FONTS.displaySemiBold,
    fontVariant: ['tabular-nums'],
  },
  iconActionBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTrack: {
    height: 6,
    borderRadius: 99,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 99,
  },
  dayActionChipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
    marginBottom: 4,
  },
  freezeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
    borderWidth: 1,
  },
  freezeChipText: {
    fontSize: 11.5,
    fontFamily: FONTS.bodyBold,
  },
});
