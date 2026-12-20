import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnimatedCheckCircle } from '@/components/AnimatedCheckCircle';
import { type ChainViewMode, SpiralChainView } from '@/components/SpiralChainView';
import { useAppStore, useModalStore } from '@/store/AppContext';
import { getCardShadow } from '@/theme/colors';
import type { GoalPeriod, HabitItem } from '@/types/app';
import { computeChainStats } from '@/utils/chainStats';
import {
  addDays,
  DAYS_SHORT_TR,
  diffDays,
  formatDayMonthTR,
  getTodayDate,
  MONTHS_TR,
  parseDateKey,
  toDateKey,
} from '@/utils/dates';
import {
  getFrequencyLabelTR,
  getHabitFrequency,
  getHabitsForDate,
} from '@/utils/habitVisibility';

export default function HabitsScreen() {
  const insets = useSafeAreaInsets();
  const {
    state,
    palette,
    toggleHabitCompletion,
    toggleRoutineStep,
    incrementGoal,
    resetGoal,
    resetGoalsByPeriod,
  } = useAppStore();
  const { setActiveModal } = useModalStore();

  // Default: Haftalık (Weekly) chain view!
  const [chainMode, setChainMode] = useState<ChainViewMode>('weekly');
  const [selectedDayOffset, setSelectedDayOffset] = useState(0);
  const [goalPeriod, setGoalPeriod] = useState<GoalPeriod>('weekly');
  const [expandedRoutineId, setExpandedRoutineId] = useState<string | null>(null);
  const [completingKeys, setCompletingKeys] = useState<Record<string, boolean>>({});
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((t) => clearTimeout(t));
    };
  }, []);

  const handleToggleHabitAnimated = useCallback(
    (dateKey: string, habitId: string, currentlyDone: boolean) => {
      if (currentlyDone) {
        toggleHabitCompletion(dateKey, habitId);
        return;
      }
      const key = `${dateKey}::${habitId}`;
      setCompletingKeys((prev) => {
        if (prev[key]) return prev;
        return { ...prev, [key]: true };
      });
      const timer = setTimeout(() => {
        toggleHabitCompletion(dateKey, habitId);
        setCompletingKeys((prev) => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
      }, 410);
      timersRef.current.push(timer);
    },
    [toggleHabitCompletion]
  );

  const cardShadow = useMemo(() => getCardShadow(palette.mode), [palette.mode]);
  const today = useMemo(() => getTodayDate(), []);
  const selectedDate = useMemo(
    () => addDays(today, selectedDayOffset),
    [today, selectedDayOffset]
  );
  const selectedKey = toDateKey(selectedDate);
  const prevDate = useMemo(() => addDays(selectedDate, -1), [selectedDate]);
  const nextDate = useMemo(() => addDays(selectedDate, 1), [selectedDate]);
  const isFutureDay = selectedDayOffset > 0;

  const stats = useMemo(
    () => computeChainStats(state.completions, state.habits, 'all'),
    [state.completions, state.habits]
  );

  const { todoHabits, doneHabits } = useMemo(
    () => getHabitsForDate(selectedKey, state.habits, state.completions),
    [selectedKey, state.habits, state.completions]
  );
  const visibleTotalCount = todoHabits.length + doneHabits.length;
  const filteredGoals = useMemo(
    () => state.goals.filter((g) => g.period === goalPeriod),
    [state.goals, goalPeriod]
  );
  const hasAnyGoalProgress = useMemo(
    () => filteredGoals.some((g) => g.current > 0),
    [filteredGoals]
  );

  const weekOfMonth = Math.ceil(selectedDate.getDate() / 7);
  const dayTitle =
    selectedDayOffset === 0
      ? 'Bugün'
      : selectedDayOffset === -1
      ? 'Dün'
      : selectedDayOffset === 1
      ? 'Yarın'
      : formatDayMonthTR(selectedDate);

  const centerLabel =
    chainMode === 'weekly'
      ? `${MONTHS_TR[selectedDate.getMonth()].toUpperCase()} ${weekOfMonth}.H`
      : chainMode === 'monthly'
      ? `${MONTHS_TR[selectedDate.getMonth()].toUpperCase()} ${selectedDate.getFullYear()}`
      : `${selectedDate.getFullYear()} ZİNCİRİM`;

  const chainNavCenterLabel =
    chainMode === 'weekly'
      ? `${MONTHS_TR[selectedDate.getMonth()]} · ${weekOfMonth}. Hafta`
      : chainMode === 'monthly'
      ? `${MONTHS_TR[selectedDate.getMonth()]} ${selectedDate.getFullYear()}`
      : `${selectedDate.getFullYear()}`;

  const stepChainPeriod = useCallback(
    (dir: -1 | 1) => {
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
    [chainMode, selectedDate, today]
  );

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_evt, gesture) =>
          Math.abs(gesture.dx) > 22 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.4,
        onPanResponderRelease: (_evt, gesture) => {
          if (gesture.dx < -45) {
            setSelectedDayOffset((prev) => prev + 1);
          } else if (gesture.dx > 45) {
            setSelectedDayOffset((prev) => prev - 1);
          }
        },
      }),
    []
  );

  const handleSelectSpiralDate = useCallback(
    (dateKey: string) => {
      const clicked = parseDateKey(dateKey);
      setSelectedDayOffset(diffDays(clicked, today));
    },
    [today]
  );

  const renderHabitRow = (habit: HabitItem, isDone: boolean) => {
    const isRoutine = habit.type === 'routine' && Array.isArray(habit.steps);
    const freq = getHabitFrequency(habit);
    const isExpanded = expandedRoutineId === habit.id;
    const isCompleting = Boolean(completingKeys[`${selectedKey}::${habit.id}`]);
    const visualDone = isDone || isCompleting;
    const stepArr =
      state.routineStepState[selectedKey]?.[habit.id] ??
      (isRoutine && habit.steps ? habit.steps.map(() => isDone) : []);

    return (
      <View
        key={habit.id}
        style={[
          styles.habitCard,
          {
            backgroundColor: isCompleting
              ? palette.emeraldBg
              : isDone
              ? palette.surfaceTint
              : palette.surface,
            borderColor: isCompleting
              ? palette.emerald
              : isDone
              ? palette.border
              : palette.borderSoft,
          },
        ]}
      >
        <View style={styles.habitRow}>
          <Pressable
            disabled={isFutureDay || isCompleting}
            onPress={() => handleToggleHabitAnimated(selectedKey, habit.id, isDone)}
            hitSlop={6}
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
              {freq !== 'daily' && (
                <View
                  style={[
                    styles.freqBadge,
                    {
                      backgroundColor:
                        freq === 'weekly' ? palette.blueSoft : palette.amberBg,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.freqBadgeText,
                      {
                        color: freq === 'weekly' ? palette.blue : palette.amberText,
                      },
                    ]}
                  >
                    {getFrequencyLabelTR(freq)}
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
                  ? `Rutin · ${stepArr.filter(Boolean).length}/${habit.steps.length} adım`
                  : habit.tag}
              </Text>
            </View>
          </View>

          {isRoutine && (
            <Pressable
              onPress={() => setExpandedRoutineId(isExpanded ? null : habit.id)}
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
              const checked = Boolean(stepArr[idx]);
              return (
                <Pressable
                  key={`${habit.id}_step_${idx}`}
                  disabled={isFutureDay}
                  onPress={() => toggleRoutineStep(selectedKey, habit.id, idx)}
                  style={[
                    styles.stepRow,
                    { backgroundColor: checked ? palette.emeraldBg : palette.surfaceTint },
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
      </View>
    );
  };

  return (
    <LinearGradient
      colors={[palette.bgGradientTop, palette.bg, palette.bgGradientBottom]}
      style={styles.screen}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom, 12) + 128 },
        ]}
      >
        {/* Clean Minimal Header (No top filter pills!) */}
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.screenTitle, { color: palette.ink }]}>Zinciri Kırma</Text>
            <Text style={[styles.screenSubtitle, { color: palette.muted }]}>
              {formatDayMonthTR(today)} · {Math.ceil(today.getDate() / 7)}. Hafta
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
          <View style={[styles.modeTabs, { backgroundColor: palette.surfaceSoft }]}>
            {(
              [
                { id: 'weekly', label: 'Haftalık' },
                { id: 'monthly', label: 'Aylık' },
                { id: 'yearly', label: 'Yıllık' },
              ] as const
            ).map((tab) => {
              const active = chainMode === tab.id;
              return (
                <Pressable
                  key={tab.id}
                  onPress={() => setChainMode(tab.id)}
                  style={[
                    styles.modeTabBtn,
                    active && { backgroundColor: palette.surface },
                  ]}
                >
                  <Text
                    style={[
                      styles.modeTabText,
                      { color: active ? palette.blue : palette.muted },
                    ]}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <SpiralChainView
            mode={chainMode}
            anchorDate={selectedDate}
            completions={state.completions}
            habits={state.habits}
            selectedDateKey={selectedKey}
            score={stats.score}
            centerLabel={centerLabel}
            onSelectDateKey={handleSelectSpiralDate}
          />
        </View>

        {/* FULL-WIDTH PREV / NEXT CHAIN PERIOD NAVIGATION BAR (One-Handed UX) */}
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
              { backgroundColor: palette.surfaceSoft },
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="chevron-back" size={17} color={palette.inkSecondary} />
            <Text style={[styles.bottomNavBtnText, { color: palette.inkSecondary }]}>
              Önceki
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setSelectedDayOffset(0)}
            style={styles.bottomNavCenter}
          >
            <Text numberOfLines={1} style={[styles.bottomNavTitle, { color: palette.ink }]}>
              {chainNavCenterLabel}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => stepChainPeriod(1)}
            style={({ pressed }) => [
              styles.bottomNavBtn,
              { backgroundColor: palette.surfaceSoft },
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.bottomNavBtnText, { color: palette.inkSecondary }]}>
              Sonraki
            </Text>
            <Ionicons name="chevron-forward" size={17} color={palette.inkSecondary} />
          </Pressable>
        </View>

        {/* SWIPEABLE DAY VIEW: Prev / Selected / Next */}
        <View
          style={[
            styles.card,
            cardShadow,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
          {...panResponder.panHandlers}
        >
          <View style={styles.dayNavRow}>
            <Pressable
              onPress={() => setSelectedDayOffset((p) => p - 1)}
              style={[styles.dayNavBtn, { backgroundColor: palette.surfaceSoft }]}
            >
              <Ionicons name="chevron-back" size={15} color={palette.inkSecondary} />
              <Text style={[styles.dayNavText, { color: palette.inkSecondary }]}>
                {prevDate.getDate()} {DAYS_SHORT_TR[prevDate.getDay()]}
              </Text>
            </Pressable>

            <View style={styles.dayCenter}>
              <Text numberOfLines={1} style={[styles.dayCenterTitle, { color: palette.ink }]}>
                {dayTitle}
              </Text>
              <Text
                numberOfLines={1}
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
              onPress={() => setSelectedDayOffset((p) => p + 1)}
              style={[styles.dayNavBtn, { backgroundColor: palette.surfaceSoft }]}
            >
              <Text style={[styles.dayNavText, { color: palette.inkSecondary }]}>
                {nextDate.getDate()} {DAYS_SHORT_TR[nextDate.getDay()]}
              </Text>
              <Ionicons name="chevron-forward" size={15} color={palette.inkSecondary} />
            </Pressable>
          </View>

          {selectedDayOffset !== 0 && (
            <Pressable
              onPress={() => setSelectedDayOffset(0)}
              style={[styles.todayChip, { backgroundColor: palette.blueSoft }]}
            >
              <Text style={[styles.todayChipText, { color: palette.blue }]}>Bugüne Dön</Text>
            </Pressable>
          )}

          {/* Yapılacaklar */}
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionLabel, { color: palette.mutedLight }]}>
              {isFutureDay ? 'PLANLANANLAR' : 'YAPILACAKLAR'} ({todoHabits.length})
            </Text>
            <Text style={[styles.swipeHint, { color: palette.mutedLight }]}>← Kaydır →</Text>
          </View>

          {state.habits.length === 0 ? (
            <View style={[styles.allDoneBanner, { backgroundColor: palette.surfaceSoft }]}>
              <Ionicons name="add-circle-outline" size={17} color={palette.blue} />
              <Text style={[styles.allDoneText, { color: palette.muted }]}>
                Henüz alışkanlık yok. Ortadaki + ile ilk halkayı ekle
              </Text>
            </View>
          ) : todoHabits.length === 0 ? (
            <View style={[styles.allDoneBanner, { backgroundColor: palette.emeraldBg }]}>
              <Ionicons name="checkmark-circle" size={17} color={palette.emerald} />
              <Text style={[styles.allDoneText, { color: palette.emerald }]}>
                Harika! Bu günün tüm halkaları tamamlandı
              </Text>
            </View>
          ) : (
            <View style={styles.listGap}>
              {todoHabits.map((h) => renderHabitRow(h, false))}
            </View>
          )}

          {/* Yapılanlar */}
          {doneHabits.length > 0 && (
            <View style={[styles.doneSection, { borderTopColor: palette.borderSoft }]}>
              <Text style={[styles.sectionLabel, { color: palette.mutedLight, marginBottom: 8 }]}>
                YAPILANLAR ({doneHabits.length})
              </Text>
              <View style={styles.listGap}>
                {doneHabits.map((h) => renderHabitRow(h, true))}
              </View>
            </View>
          )}
        </View>

        {/* RESETTABLE WEEKLY / MONTHLY / YEARLY GOALS */}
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
              <Pressable onPress={() => setActiveModal('goal')}>
                <Text style={[styles.linkAction, { color: palette.blue }]}>+ Ekle</Text>
              </Pressable>
            </View>
          </View>

          <View style={[styles.goalTabs, { backgroundColor: palette.surfaceSoft }]}>
            {(
              [
                { id: 'weekly', label: 'Haftalık' },
                { id: 'monthly', label: 'Aylık' },
                { id: 'yearly', label: 'Yıllık' },
              ] as const
            ).map((tab) => {
              const active = goalPeriod === tab.id;
              return (
                <Pressable
                  key={tab.id}
                  onPress={() => setGoalPeriod(tab.id)}
                  style={[
                    styles.goalTabBtn,
                    active && { backgroundColor: palette.surface },
                  ]}
                >
                  <Text
                    style={[
                      styles.goalTabText,
                      { color: active ? palette.blue : palette.muted },
                    ]}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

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
                  <View
                    key={goal.id}
                    style={[
                      styles.goalCard,
                      { backgroundColor: palette.surfaceTint, borderColor: palette.border },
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
                            style={[styles.iconActionBtn, { backgroundColor: palette.surfaceSoft }]}
                          >
                            <Ionicons name="refresh-outline" size={13} color={palette.muted} />
                          </Pressable>
                        )}
                        <Pressable
                          accessibilityLabel="Hedefi artır"
                          onPress={() => incrementGoal(goal.id)}
                          style={[
                            styles.iconActionBtn,
                            { backgroundColor: isCompleted ? palette.emeraldBg : palette.blueSoft },
                          ]}
                        >
                          <Ionicons
                            name={isCompleted ? 'checkmark' : 'add'}
                            size={15}
                            color={isCompleted ? palette.emerald : palette.blue}
                          />
                        </Pressable>
                      </View>
                    </View>
                    <View style={[styles.progressTrack, { backgroundColor: palette.surfaceSoft }]}>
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
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>
    </LinearGradient>
  );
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
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  screenSubtitle: {
    fontSize: 13,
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
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  card: {
    borderRadius: 26,
    padding: 15,
    borderWidth: 1,
  },
  modeTabs: {
    flexDirection: 'row',
    borderRadius: 15,
    padding: 4,
    gap: 4,
    marginBottom: 4,
  },
  modeTabBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 11,
    alignItems: 'center',
  },
  modeTabText: {
    fontSize: 12,
    fontWeight: '700',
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
    gap: 4,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 13,
    minWidth: 88,
  },
  bottomNavBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  bottomNavCenter: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  bottomNavTitle: {
    fontSize: 13,
    fontWeight: '800',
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
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 12,
    flexShrink: 0,
  },
  dayNavText: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  dayCenter: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  dayCenterTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  dayCenterSub: {
    fontSize: 11,
    fontWeight: '700',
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
    fontWeight: '700',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    paddingHorizontal: 2,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  swipeHint: {
    fontSize: 11,
    fontWeight: '600',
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
    fontWeight: '600',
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
    fontWeight: '600',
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
    fontWeight: '700',
  },
  habitMeta: {
    fontSize: 11,
    fontWeight: '500',
  },
  expandChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  expandChipText: {
    fontSize: 11,
    fontWeight: '700',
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
    fontWeight: '700',
  },
  stepLabel: {
    fontSize: 12,
    fontWeight: '500',
  },
  goalsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  goalsHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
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
    fontWeight: '700',
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  linkAction: {
    fontSize: 13,
    fontWeight: '700',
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
    borderRadius: 12,
    alignItems: 'center',
  },
  goalTabText: {
    fontSize: 12,
    fontWeight: '600',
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
    fontWeight: '600',
  },
  goalRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  goalProgressText: {
    fontSize: 12,
    fontWeight: '700',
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
});
