import React, { useCallback, useDeferredValue, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';
import { AppText as Text } from '@/components/AppText';
import Ionicons from '@expo/vector-icons/Ionicons';
import { IosBlurView as BlurView } from '@/components/IosBlurView';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnimatedCheckCircle } from '@/components/AnimatedCheckCircle';
import {
  CalendarVisibilityModal,
  countHiddenInCalendarMode,
} from '@/components/CalendarVisibilityModal';
import { SoftEnterView } from '@/components/SoftEnterView';
import { useFocusedStore } from '@/hooks/useFocusedStore';
import type { AppContextValue } from '@/store/AppContext';
import { getCardShadow, type ThemePalette } from '@/theme/colors';
import { FONTS } from '@/theme/typography';
import {
  getCategoryById,
  type ExpenseEntry,
} from '@/types/app';
import { getCompletionRatio } from '@/utils/chainStats';
import {
  formatCurrency,
  MONTHS_TR,
  parseDateKey,
  toMonthKey,
  WEEKDAYS_CAL_TR,
} from '@/utils/dates';
import {
  getFrequencyLabelTR,
  getHabitFrequency,
  getHabitIntervalDays,
  getHabitsForDate,
  getIntervalLabelTR,
  isHabitDueOnDate,
} from '@/utils/habitVisibility';
import {
  lockTabPagerDuringVerticalScroll,
  unlockTabPagerAfterVerticalScroll,
} from '@/utils/pagerLock';
import {
  getRecurringInstallmentBadge,
  getRecurringScheduleLabel,
  isRecurringDueOnDate,
  isRecurringExpenseEntry,
  isRecurringIncome,
  isRecurringPaidForPeriod,
  parseRecurringIncomeId,
} from '@/utils/recurring';

type CalendarMode = 'finance' | 'habits';

interface DayEventPill {
  id: string;
  label: string;
  paid?: boolean;
  kind: 'recurring' | 'expense' | 'income' | 'habit' | 'habitScheduled' | 'freeze';
}

const EMPTY_PILLS: DayEventPill[] = [];

interface CalendarDayCellProps {
  day: number;
  isLastCol: boolean;
  isToday: boolean;
  isSelected: boolean;
  pills: DayEventPill[];
  palette: ThemePalette;
  onSelectDay: (day: number) => void;
}

const CalendarDayCell = React.memo(function CalendarDayCell({
  day,
  isLastCol,
  isToday,
  isSelected,
  pills,
  palette,
  onSelectDay,
}: CalendarDayCellProps) {
  const visiblePills = pills.length > 2 ? pills.slice(0, 2) : pills;
  const overflowCount = pills.length - visiblePills.length;

  return (
    <Pressable
      onPress={() => onSelectDay(day)}
      style={[
        styles.gridCell,
        !isLastCol && {
          borderRightWidth: StyleSheet.hairlineWidth,
          borderRightColor: palette.gridLine,
        },
        isSelected && { backgroundColor: palette.blueSoft },
      ]}
    >
      <View style={[styles.dayNumPill, isToday && { backgroundColor: palette.blue }]}>
        <Text
          rawAndroidText
          style={[
            styles.dayNumText,
            {
              color: isToday
                ? '#FFFFFF'
                : isSelected
                ? palette.blue
                : palette.inkSecondary,
            },
            (isToday || isSelected) && { fontFamily: FONTS.bodyBold },
          ]}
        >
          {day}
        </Text>
      </View>

      <View style={styles.cellEvents}>
        {visiblePills.map((p) => {
          let pillBg = palette.surfaceSoft;
          let pillText = palette.inkSecondary;

          if (p.kind === 'recurring') {
            pillBg = p.paid ? palette.emeraldBg : palette.blue;
            pillText = p.paid ? palette.emerald : '#FFFFFF';
          } else if (p.kind === 'income') {
            pillBg = palette.emeraldBg;
            pillText = palette.emerald;
          } else if (p.kind === 'habit') {
            pillBg = palette.emeraldBg;
            pillText = palette.emerald;
          } else if (p.kind === 'habitScheduled') {
            pillBg = palette.blueSoft;
            pillText = palette.blue;
          } else if (p.kind === 'freeze') {
            pillBg = 'rgba(6, 182, 212, 0.16)';
            pillText = '#0891B2';
          } else if (p.kind === 'expense') {
            pillBg = palette.roseSoft;
            pillText = palette.rose;
          }

          return (
            <View key={p.id} style={[styles.eventPill, { backgroundColor: pillBg }]}>
              <Text
                numberOfLines={1}
                style={[
                  styles.eventPillText,
                  { color: pillText },
                  p.paid && styles.strikeText,
                ]}
              >
                {p.label}
              </Text>
            </View>
          );
        })}
        {overflowCount > 0 && (
          <Text style={[styles.moreText, { color: palette.muted }]}>
            +{overflowCount}
          </Text>
        )}
      </View>
    </Pressable>
  );
});

const CalendarScreenContent = React.memo(function CalendarScreenContent({
  store,
}: {
  store: AppContextValue;
}) {
  const insets = useSafeAreaInsets();
  const {
    state,
    palette,
    todayKey,
    lastAddedId,
    toggleRecurringPaid,
    toggleHabitCompletion,
  } = store;

  const cardShadow = useMemo(() => getCardShadow(palette.mode), [palette.mode]);
  const today = useMemo(() => parseDateKey(todayKey), [todayKey]);
  const [calendarMode, setCalendarMode] = useState<CalendarMode>('finance');
  const [filterModalOpen, setFilterModalOpen] = useState(false);
  const [{ year, month }, setYearMonth] = useState(() => ({
    year: today.getFullYear(),
    month: today.getMonth(),
  }));
  const [selectedDay, setSelectedDay] = useState(today.getDate());

  const isDark = palette.mode === 'dark';
  const monthKey = toMonthKey(year, month);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7;
  const clampedDay = Math.min(selectedDay, daysInMonth);
  const selectedKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
  const isSelectedFuture = selectedKey > todayKey;

  const monthlyRecurringTotal = useMemo(() => {
    let sum = 0;
    for (let d = 1; d <= daysInMonth; d += 1) {
      const dateObj = new Date(year, month, d);
      for (let i = 0; i < state.recurringPayments.length; i += 1) {
        const r = state.recurringPayments[i];
        if (isRecurringIncome(r)) continue;
        if (isRecurringDueOnDate(r, dateObj)) {
          sum += r.amount;
        }
      }
    }
    return sum;
  }, [state.recurringPayments, year, month, daysInMonth]);

  // Count days in current displayed month with >= 50% chain completion
  const completedChainDaysInMonth = useMemo(() => {
    let count = 0;
    for (let d = 1; d <= daysInMonth; d += 1) {
      const k = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      if (getCompletionRatio(k, state.completions, state.habits, 'all') >= 0.5) {
        count += 1;
      }
    }
    return count;
  }, [daysInMonth, year, month, state.completions, state.habits]);

  const weeks = useMemo(() => {
    const prevMonthDays = new Date(year, month, 0).getDate();
    const cells: { day: number; offset: -1 | 0 | 1 }[] = [];
    for (let i = 0; i < firstWeekday; i += 1) {
      cells.push({ day: prevMonthDays - firstWeekday + 1 + i, offset: -1 });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      cells.push({ day: d, offset: 0 });
    }
    let nextDay = 1;
    // Always pad to 42 cells (6 standard rows) so calendar height NEVER shifts between months!
    while (cells.length < 42) {
      cells.push({ day: nextDay, offset: 1 });
      nextDay += 1;
    }

    const rows: { day: number; offset: -1 | 0 | 1 }[][] = [];
    for (let i = 0; i < 42; i += 7) {
      rows.push(cells.slice(i, i + 7));
    }
    return rows;
  }, [year, month, firstWeekday, daysInMonth]);

  const handleSelectAdjacentDay = useCallback((offset: -1 | 1, day: number) => {
    setYearMonth((prev) => {
      const nextDate = new Date(prev.year, prev.month + offset, 1);
      return { year: nextDate.getFullYear(), month: nextDate.getMonth() };
    });
    setSelectedDay(day);
  }, []);

  const expensesByDate = useMemo(() => {
    const map = new Map<string, ExpenseEntry[]>();
    state.expenses.forEach((e) => {
      // Recurring payments already appear in PLANLI ÖDEMELER with paid state; avoid duplicating them as separate red pills
      if (isRecurringExpenseEntry(e.id)) return;
      const arr = map.get(e.date);
      if (arr) arr.push(e);
      else map.set(e.date, [e]);
    });
    return map;
  }, [state.expenses]);

  const selectedDateObj = useMemo(
    () => new Date(year, month, clampedDay),
    [year, month, clampedDay]
  );

  const calVis = useMemo(
    () => state.calendarVisibility ?? {},
    [state.calendarVisibility]
  );
  const hiddenHabitSet = useMemo(
    () => new Set(calVis.hiddenHabitIds ?? []),
    [calVis.hiddenHabitIds]
  );
  const hiddenCatSet = useMemo(
    () => new Set(calVis.hiddenCategoryIds ?? []),
    [calVis.hiddenCategoryIds]
  );
  const hiddenRecSet = useMemo(
    () => new Set(calVis.hiddenRecurringIds ?? []),
    [calVis.hiddenRecurringIds]
  );
  const activeModeHiddenCount = useMemo(
    () => countHiddenInCalendarMode(calVis, calendarMode),
    [calVis, calendarMode]
  );

  const dayRecurringAll = useMemo(
    () => state.recurringPayments.filter((r) => isRecurringDueOnDate(r, selectedDateObj)),
    [state.recurringPayments, selectedDateObj]
  );
  const dayRecurring = useMemo(
    () =>
      dayRecurringAll.filter(
        (r) => !hiddenRecSet.has(r.id) && (isRecurringIncome(r) || !hiddenCatSet.has(r.category))
      ),
    [dayRecurringAll, hiddenRecSet, hiddenCatSet]
  );
  const dayExpensesAll = useMemo(
    () => expensesByDate.get(selectedKey) ?? [],
    [expensesByDate, selectedKey]
  );
  const dayExpenses = useMemo(
    () =>
      calVis.hideDailyExpenses
        ? []
        : dayExpensesAll.filter((e) => !hiddenCatSet.has(e.category)),
    [dayExpensesAll, calVis.hideDailyExpenses, hiddenCatSet]
  );
  const dayIncomesAll = useMemo(
    () =>
      state.incomes.filter(
        // Recurring incomes already appear in PLANLI ÖDEMELER with received state; avoid duplicating them
        (i) => i.date === selectedKey && !parseRecurringIncomeId(i.id)
      ),
    [state.incomes, selectedKey]
  );
  const dayIncomes = useMemo(
    () => (calVis.hideIncomes ? [] : dayIncomesAll),
    [dayIncomesAll, calVis.hideIncomes]
  );
  const daySavingsTxsAll = useMemo(
    () => (state.savingsTransactions ?? []).filter((t) => t.date === selectedKey),
    [state.savingsTransactions, selectedKey]
  );
  const daySavingsTxs = useMemo(
    () => (calVis.hideSavings ? [] : daySavingsTxsAll),
    [daySavingsTxsAll, calVis.hideSavings]
  );
  const isSelectedFrozen =
    !calVis.hideFreezeBadges && Boolean(state.freezeDates?.includes(selectedKey));
  const { todoHabits: dayTodoHabits, doneHabits: dayDoneHabits } = useMemo(
    () => getHabitsForDate(selectedKey, state.habits, state.completions),
    [selectedKey, state.habits, state.completions]
  );
  const dayAllHabitsCount = dayDoneHabits.length + dayTodoHabits.length;
  const dayVisibleHabits = useMemo(
    () =>
      [...dayDoneHabits, ...dayTodoHabits].filter((h) => !hiddenHabitSet.has(h.id)),
    [dayDoneHabits, dayTodoHabits, hiddenHabitSet]
  );
  const hiddenFinanceDayCount =
    dayRecurringAll.length -
    dayRecurring.length +
    (dayExpensesAll.length - dayExpenses.length) +
    (dayIncomesAll.length - dayIncomes.length) +
    (daySavingsTxsAll.length - daySavingsTxs.length);
  const hiddenHabitDayCount = dayAllHabitsCount - dayVisibleHabits.length;
  const dayDoneHabitIds = useMemo(
    () => new Set(dayDoneHabits.map((h) => h.id)),
    [dayDoneHabits]
  );
  const dayHabitPct = useMemo(
    () => Math.round(getCompletionRatio(selectedKey, state.completions, state.habits, 'all') * 100),
    [selectedKey, state.completions, state.habits]
  );

  // Defer the HIDDEN calendar mode's month recalculation so stepping months computes ONLY
  // the visible mode synchronously on Frame 0 while keeping instant 0ms mode toggle!
  const deferredYearMonth = useDeferredValue({ year, month });
  const financeYear = calendarMode === 'finance' ? year : deferredYearMonth.year;
  const financeMonth = calendarMode === 'finance' ? month : deferredYearMonth.month;
  const financeDaysInMonth = new Date(financeYear, financeMonth + 1, 0).getDate();
  const financeMonthKey = toMonthKey(financeYear, financeMonth);

  const habitYear = calendarMode === 'habits' ? year : deferredYearMonth.year;
  const habitMonth = calendarMode === 'habits' ? month : deferredYearMonth.month;
  const habitDaysInMonth = new Date(habitYear, habitMonth + 1, 0).getDate();

  // Cache finance & habit month cell pills INDEPENDENTLY so toggling Harcama <-> Zincir does ZERO recomputation!
  const financePillsByDay = useMemo(() => {
    const map = new Map<number, DayEventPill[]>();
    const ymPrefix = `${financeYear}-${String(financeMonth + 1).padStart(2, '0')}-`;
    for (let day = 1; day <= financeDaysInMonth; day += 1) {
      const dKey = `${ymPrefix}${String(day).padStart(2, '0')}`;
      const dateObj = new Date(financeYear, financeMonth, day);
      const pills: DayEventPill[] = [];
      for (let i = 0; i < state.recurringPayments.length; i += 1) {
        const r = state.recurringPayments[i];
        if (hiddenRecSet.has(r.id) || (!isRecurringIncome(r) && hiddenCatSet.has(r.category))) {
          continue;
        }
        if (!isRecurringDueOnDate(r, dateObj)) continue;
        pills.push({
          id: `${r.id}_${day}`,
          label: r.title,
          paid: isRecurringPaidForPeriod(r, financeMonthKey, dKey),
          kind: isRecurringIncome(r) ? 'income' : 'recurring',
        });
      }
      if (!calVis.hideDailyExpenses) {
        const exps = expensesByDate.get(dKey);
        if (exps) {
          for (let i = 0; i < exps.length; i += 1) {
            const e = exps[i];
            if (hiddenCatSet.has(e.category)) continue;
            pills.push({ id: e.id, label: e.title, kind: 'expense' });
          }
        }
      }
      if (pills.length > 0) map.set(day, pills);
    }
    return map;
  }, [
    financeYear,
    financeMonth,
    financeDaysInMonth,
    financeMonthKey,
    state.recurringPayments,
    expensesByDate,
    hiddenRecSet,
    hiddenCatSet,
    calVis.hideDailyExpenses,
  ]);

  const habitPillsByDay = useMemo(() => {
    const map = new Map<number, DayEventPill[]>();
    const ymPrefix = `${habitYear}-${String(habitMonth + 1).padStart(2, '0')}-`;
    const intervalHabits = state.habits.filter(
      (h) => !hiddenHabitSet.has(h.id) && getHabitIntervalDays(h) > 1
    );
    const freezeSet = new Set(state.freezeDates ?? []);

    for (let day = 1; day <= habitDaysInMonth; day += 1) {
      const dKey = `${ymPrefix}${String(day).padStart(2, '0')}`;
      const pills: DayEventPill[] = [];
      if (!calVis.hideFreezeBadges && freezeSet.has(dKey)) {
        pills.push({ id: `frz_${dKey}`, label: '❄ Mola', kind: 'freeze' });
      }
      const doneSet =
        dKey <= todayKey && state.completions[dKey]?.length
          ? new Set(state.completions[dKey])
          : null;

      if (doneSet) {
        for (let i = 0; i < state.habits.length; i += 1) {
          const h = state.habits[i];
          if (hiddenHabitSet.has(h.id)) continue;
          if (doneSet.has(h.id)) {
            pills.push({ id: h.id, label: h.title, kind: 'habit' });
          }
        }
      }

      // Show every-N-days scheduled habits/routines across the entire calendar (past, today & future!)
      for (let i = 0; i < intervalHabits.length; i += 1) {
        const h = intervalHabits[i];
        if (doneSet?.has(h.id)) continue;
        if (isHabitDueOnDate(h, dKey)) {
          pills.push({ id: `sched_${h.id}`, label: h.title, kind: 'habitScheduled' });
        }
      }

      if (pills.length > 0) map.set(day, pills);
    }
    return map;
  }, [
    habitYear,
    habitMonth,
    habitDaysInMonth,
    todayKey,
    state.completions,
    state.habits,
    state.freezeDates,
    hiddenHabitSet,
    calVis.hideFreezeBadges,
  ]);

  const goPrevMonth = useCallback(() => {
    setYearMonth((prev) =>
      prev.month === 0
        ? { year: prev.year - 1, month: 11 }
        : { year: prev.year, month: prev.month - 1 }
    );
  }, []);

  const goNextMonth = useCallback(() => {
    setYearMonth((prev) =>
      prev.month === 11
        ? { year: prev.year + 1, month: 0 }
        : { year: prev.year, month: prev.month + 1 }
    );
  }, []);

  // Native RNGH swipe ONLY on the Month navigation bar (< Önceki Ay | Ay Yıl | Sonraki Ay >)
  const monthNavGesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-14, 14])
        .failOffsetY([-18, 18])
        .onEnd((e) => {
          'worklet';
          if (e.translationX < -28 || e.velocityX < -350) {
            runOnJS(goNextMonth)();
          } else if (e.translationX > 28 || e.velocityX > 350) {
            runOnJS(goPrevMonth)();
          }
        }),
    [goNextMonth, goPrevMonth]
  );

  const toggleCalendarMode = useCallback(() => {
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
    setCalendarMode((prev) => (prev === 'finance' ? 'habits' : 'finance'));
  }, []);

  const switcherGradient = useMemo<readonly [string, string, string]>(
    () =>
      isDark
        ? [
            'rgba(37, 74, 138, 0.92)',
            'rgba(24, 54, 108, 0.90)',
            'rgba(18, 42, 88, 0.94)',
          ]
        : [
            'rgba(240, 247, 255, 0.96)',
            'rgba(202, 226, 255, 0.90)',
            'rgba(165, 206, 255, 0.84)',
          ],
    [isDark]
  );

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
        {/* Clean Header reflecting active Calendar Mode */}
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.screenTitle, { color: palette.ink }]}>
              {MONTHS_TR[month]} {year}
            </Text>
            <Text style={[styles.screenSubtitle, { color: palette.muted }]}>
              {calendarMode === 'finance'
                ? `Ödeme & Harcama · ${formatCurrency(monthlyRecurringTotal, state.currency)}`
                : `Zincir Takvimi · ${completedChainDaysInMonth} gün tamamlandı`}
            </Text>
          </View>
          <View style={styles.headerRightGroup}>
            <Pressable
              accessibilityLabel="Takvimde gösterilenleri filtrele"
              onPress={() => setFilterModalOpen(true)}
              style={({ pressed }) => [
                styles.filterIconBtn,
                {
                  backgroundColor:
                    activeModeHiddenCount > 0 ? palette.amberBg : palette.surfaceSoft,
                  borderColor:
                    activeModeHiddenCount > 0 ? palette.amberBorder : palette.border,
                },
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name={activeModeHiddenCount > 0 ? 'eye-off-outline' : 'options-outline'}
                size={15}
                color={
                  activeModeHiddenCount > 0 ? palette.amberText : palette.inkSecondary
                }
              />
              {activeModeHiddenCount > 0 && (
                <Text style={[styles.filterCountText, { color: palette.amberText }]}>
                  {activeModeHiddenCount}
                </Text>
              )}
            </Pressable>

            <View
              style={[
                styles.countChip,
                { backgroundColor: palette.blueSoft, borderColor: palette.border },
              ]}
            >
              <Ionicons
                name={calendarMode === 'finance' ? 'wallet-outline' : 'link-outline'}
                size={13}
                color={palette.blue}
              />
              <Text style={[styles.countChipText, { color: palette.blue }]}>
                {calendarMode === 'finance' ? 'Cüzdan' : 'Zincir'}
              </Text>
            </View>
          </View>
        </View>

        {/* GOOGLE CALENDAR STYLE SPACIOUS GRID */}
        <View
          style={[
            styles.calendarShell,
            cardShadow,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={[styles.weekdayRow, { borderBottomColor: palette.gridLine }]}>
            {WEEKDAYS_CAL_TR.map((wd) => (
              <Text key={wd} style={[styles.weekdayLabel, { color: palette.muted }]}>
                {wd.toUpperCase()}
              </Text>
            ))}
          </View>

          {/* Keep both mode grids mounted so switching Harcama <-> Zincir is 0ms display toggle with zero view mount/unmount */}
          <View style={calendarMode !== 'finance' && styles.hiddenPane}>
            {weeks.map((week, wIdx) => (
              <View
                key={`fin_week_${wIdx}`}
                style={[
                  styles.weekRow,
                  wIdx < weeks.length - 1 && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: palette.gridLine,
                  },
                ]}
              >
                {week.map((cell, dIdx) => {
                  const isLastCol = dIdx === 6;
                  if (cell.offset !== 0) {
                    return (
                      <Pressable
                        key={`fin_adj_${wIdx}_${dIdx}`}
                        onPress={() => handleSelectAdjacentDay(cell.offset as -1 | 1, cell.day)}
                        style={[
                          styles.gridCell,
                          !isLastCol && {
                            borderRightWidth: StyleSheet.hairlineWidth,
                            borderRightColor: palette.gridLine,
                          },
                        ]}
                      >
                        <View style={styles.dayNumPill}>
                          <Text
                            style={[
                              styles.passiveDayNum,
                              { color: palette.mutedLight },
                            ]}
                          >
                            {cell.day}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  }

                  const dKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(cell.day).padStart(2, '0')}`;
                  return (
                    <CalendarDayCell
                      key={dKey}
                      day={cell.day}
                      isLastCol={isLastCol}
                      isToday={dKey === todayKey}
                      isSelected={cell.day === clampedDay}
                      pills={financePillsByDay.get(cell.day) ?? EMPTY_PILLS}
                      palette={palette}
                      onSelectDay={setSelectedDay}
                    />
                  );
                })}
              </View>
            ))}
          </View>

          <View style={calendarMode !== 'habits' && styles.hiddenPane}>
            {weeks.map((week, wIdx) => (
              <View
                key={`hab_week_${wIdx}`}
                style={[
                  styles.weekRow,
                  wIdx < weeks.length - 1 && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: palette.gridLine,
                  },
                ]}
              >
                {week.map((cell, dIdx) => {
                  const isLastCol = dIdx === 6;
                  if (cell.offset !== 0) {
                    return (
                      <Pressable
                        key={`hab_adj_${wIdx}_${dIdx}`}
                        onPress={() => handleSelectAdjacentDay(cell.offset as -1 | 1, cell.day)}
                        style={[
                          styles.gridCell,
                          !isLastCol && {
                            borderRightWidth: StyleSheet.hairlineWidth,
                            borderRightColor: palette.gridLine,
                          },
                        ]}
                      >
                        <View style={styles.dayNumPill}>
                          <Text
                            style={[
                              styles.passiveDayNum,
                              { color: palette.mutedLight },
                            ]}
                          >
                            {cell.day}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  }

                  const dKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(cell.day).padStart(2, '0')}`;
                  return (
                    <CalendarDayCell
                      key={dKey}
                      day={cell.day}
                      isLastCol={isLastCol}
                      isToday={dKey === todayKey}
                      isSelected={cell.day === clampedDay}
                      pills={habitPillsByDay.get(cell.day) ?? EMPTY_PILLS}
                      palette={palette}
                      onSelectDay={setSelectedDay}
                    />
                  );
                })}
              </View>
            ))}
          </View>
        </View>

        {/* FULL-WIDTH MONTH NAVIGATION BAR DIRECTLY BELOW CALENDAR (native scoped swipe) */}
        <GestureDetector gesture={monthNavGesture}>
          <View
            style={[
              styles.bottomMonthBar,
              cardShadow,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
          <Pressable
            onPress={goPrevMonth}
            style={({ pressed }) => [
              styles.bottomMonthBtn,
              {
                backgroundColor: palette.surfaceSoft,
                borderColor: palette.borderSoft,
              },
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="chevron-back" size={16} color={palette.inkSecondary} />
            <Text style={[styles.bottomMonthBtnText, { color: palette.inkSecondary }]}>
              {MONTHS_TR[(month + 11) % 12]}
            </Text>
          </Pressable>

          <Text
            maxFontSizeMultiplier={1.1}
            style={[styles.bottomMonthCurrent, { color: palette.ink }]}
          >
            {MONTHS_TR[month]} {year}
          </Text>

          <Pressable
            onPress={goNextMonth}
            style={({ pressed }) => [
              styles.bottomMonthBtn,
              {
                backgroundColor: palette.surfaceSoft,
                borderColor: palette.borderSoft,
              },
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.bottomMonthBtnText, { color: palette.inkSecondary }]}>
              {MONTHS_TR[(month + 1) % 12]}
            </Text>
            <Ionicons name="chevron-forward" size={16} color={palette.inkSecondary} />
          </Pressable>
          </View>
        </GestureDetector>

        {/* SELECTED DAY DETAIL CARD (adapts to Finance vs Habits calendar mode) */}
        <View
          style={[
            styles.card,
            cardShadow,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={styles.detailHeader}>
            <Text style={[styles.cardTitle, { color: palette.ink }]}>
              {clampedDay} {MONTHS_TR[month]} {year}
            </Text>
            <View
              style={[
                styles.habitChip,
                {
                  backgroundColor:
                    calendarMode === 'habits' && isSelectedFrozen
                      ? 'rgba(6, 182, 212, 0.16)'
                      : palette.blueSoft,
                },
              ]}
            >
              <Text
                style={[
                  styles.habitChipText,
                  {
                    color:
                      calendarMode === 'habits' && isSelectedFrozen
                        ? '#0891B2'
                        : palette.blue,
                  },
                ]}
              >
                {calendarMode === 'finance'
                  ? `${dayRecurring.length + dayExpenses.length + dayIncomes.length + daySavingsTxs.length} kayıt`
                  : isSelectedFrozen
                  ? '❄ Mola Günü'
                  : `Zincir %${dayHabitPct}`}
              </Text>
            </View>
          </View>

          {/* Keep both mode detail panes mounted so AnimatedCheckCircle SVGs never remount on mode switch */}
          <View style={calendarMode !== 'finance' && styles.hiddenPane}>
            <>
              {dayRecurring.length > 0 && (
                <View style={{ gap: 8, marginTop: 12 }}>
                  <Text style={[styles.sectionLabel, { color: palette.mutedLight }]}>
                    PLANLI ÖDEMELER
                  </Text>
                  {dayRecurring.map((rec) => {
                    const isPaid = isRecurringPaidForPeriod(rec, monthKey, selectedKey);
                    const instBadge = getRecurringInstallmentBadge(rec, selectedDateObj);
                    const isInc = isRecurringIncome(rec);
                    return (
                      <SoftEnterView
                        key={rec.id}
                        animate={rec.id === lastAddedId}
                        style={[
                          styles.recurringRow,
                          {
                            backgroundColor: isPaid ? palette.surfaceTint : palette.amberBg,
                            borderColor: isPaid ? palette.emeraldBorder : palette.amberBorder,
                          },
                        ]}
                      >
                        <Pressable
                          onPress={() => toggleRecurringPaid(rec.id, monthKey, selectedKey)}
                          hitSlop={8}
                          style={styles.recCheckPress}
                        >
                          <AnimatedCheckCircle
                            checked={isPaid}
                            size={24}
                            activeColor={palette.emerald}
                            inactiveBorderColor={isInc ? palette.emerald : palette.amberText}
                          />
                        </Pressable>
                        <View style={{ flex: 1 }}>
                          <Text
                            style={[
                              styles.recTitle,
                              { color: isPaid ? palette.mutedLight : palette.ink },
                              isPaid && styles.strikeText,
                            ]}
                          >
                            {rec.title}
                          </Text>
                          <Text style={[styles.recSub, { color: palette.muted }]}>
                            {isInc ? 'Gelir · ' : ''}
                            {getRecurringScheduleLabel(rec)}
                            {instBadge ? ` · ${instBadge}` : ''} ·{' '}
                            {isInc ? '+' : ''}
                            {formatCurrency(rec.amount, state.currency)}
                          </Text>
                        </View>
                        <Pressable
                          onPress={() => toggleRecurringPaid(rec.id, monthKey, selectedKey)}
                          style={[
                            styles.paidBtn,
                            {
                              backgroundColor: isPaid ? palette.emerald : palette.surface,
                              borderColor: isPaid ? palette.emerald : palette.amberBorder,
                              borderWidth: isPaid ? 0 : 1,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.paidBtnText,
                              { color: isPaid ? '#FFFFFF' : palette.amberText },
                            ]}
                          >
                            {isPaid ? (isInc ? 'Alındı' : 'Ödendi') : isInc ? 'Al' : 'Öde'}
                          </Text>
                        </Pressable>
                      </SoftEnterView>
                    );
                  })}
                </View>
              )}

              {dayExpenses.length > 0 && (
                <View style={{ gap: 6, marginTop: 12 }}>
                  <Text style={[styles.sectionLabel, { color: palette.mutedLight }]}>
                    GÜNÜN HARCAMALARI
                  </Text>
                  {dayExpenses.map((ex) => {
                    const cat = getCategoryById(ex.category, state.expenseCategories);
                    return (
                      <View
                        key={ex.id}
                        style={[styles.dayExpenseRow, { backgroundColor: palette.surfaceTint }]}
                      >
                        <View style={styles.dayExpenseLeft}>
                          <Ionicons name={cat.icon} size={15} color={palette.blue} />
                          <Text style={[styles.dayExpenseLabel, { color: palette.inkSecondary }]}>
                            {ex.title}
                          </Text>
                        </View>
                        <Text style={[styles.dayExpenseAmt, { color: palette.rose }]}>
                          -{formatCurrency(ex.amount, state.currency)}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              )}

              {dayIncomes.length > 0 && (
                <View style={{ gap: 6, marginTop: 12 }}>
                  <Text style={[styles.sectionLabel, { color: palette.mutedLight }]}>
                    GÜNÜN GELİRLERİ
                  </Text>
                  {dayIncomes.map((inc) => (
                    <View
                      key={inc.id}
                      style={[styles.dayExpenseRow, { backgroundColor: palette.surfaceTint }]}
                    >
                      <View style={styles.dayExpenseLeft}>
                        <Ionicons
                          name="arrow-down-circle-outline"
                          size={15}
                          color={palette.emerald}
                        />
                        <Text style={[styles.dayExpenseLabel, { color: palette.inkSecondary }]}>
                          {inc.title}
                        </Text>
                      </View>
                      <Text style={[styles.dayExpenseAmt, { color: palette.emerald }]}>
                        +{formatCurrency(inc.amount, state.currency)}
                      </Text>
                    </View>
                  ))}
                </View>
              )}

              {daySavingsTxs.length > 0 && (
                <View style={{ gap: 6, marginTop: 12 }}>
                  <Text style={[styles.sectionLabel, { color: palette.mutedLight }]}>
                    KUMBARA HAREKETLERİ
                  </Text>
                  {daySavingsTxs.map((tx) => (
                    <View
                      key={tx.id}
                      style={[styles.dayExpenseRow, { backgroundColor: palette.surfaceTint }]}
                    >
                      <View style={styles.dayExpenseLeft}>
                        <Ionicons name="sparkles-outline" size={15} color={palette.blue} />
                        <Text style={[styles.dayExpenseLabel, { color: palette.inkSecondary }]}>
                          {tx.goalTitle}
                        </Text>
                      </View>
                      <Text style={[styles.dayExpenseAmt, { color: palette.blue }]}>
                        {tx.amount >= 0 ? '→ ' : '← '}
                        {formatCurrency(Math.abs(tx.amount), state.currency)}
                      </Text>
                    </View>
                  ))}
                </View>
              )}

              {dayRecurring.length === 0 &&
                dayExpenses.length === 0 &&
                dayIncomes.length === 0 &&
                daySavingsTxs.length === 0 && (
                  <Text style={[styles.emptyText, { color: palette.mutedLight }]}>
                    Bu gün için kayıtlı işlem yok.
                  </Text>
                )}

              {hiddenFinanceDayCount > 0 && (
                <Pressable
                  onPress={() => setFilterModalOpen(true)}
                  style={styles.hiddenHintBtn}
                >
                  <Ionicons name="eye-off-outline" size={12} color={palette.muted} />
                  <Text style={[styles.hiddenHintText, { color: palette.muted }]}>
                    Bu günde {hiddenFinanceDayCount} gizli kayıt var · Düzenle
                  </Text>
                </Pressable>
              )}
            </>
          </View>

          <View style={calendarMode !== 'habits' && styles.hiddenPane}>
            <View style={{ gap: 8, marginTop: 12 }}>
              <Text style={[styles.sectionLabel, { color: palette.mutedLight }]}>
                GÜNÜN ZİNCİR HALKALARI
              </Text>
              {dayVisibleHabits.length === 0 ? (
                <Text style={[styles.emptyText, { color: palette.mutedLight }]}>
                  {hiddenHabitDayCount > 0
                    ? 'Bu güne ait tüm alışkanlıklar takvim filtresinden gizlendi.'
                    : 'Henüz zincir veya alışkanlık eklenmedi.'}
                </Text>
              ) : (
                dayVisibleHabits.map((h) => {
                const isDone = dayDoneHabitIds.has(h.id);
                const freq = getHabitFrequency(h);
                const intervalDays = getHabitIntervalDays(h);
                return (
                  <Pressable
                    key={h.id}
                    disabled={isSelectedFuture}
                    onPress={() => toggleHabitCompletion(selectedKey, h.id)}
                    style={[
                      styles.habitCalRow,
                      {
                        backgroundColor: isDone ? palette.emeraldBg : palette.surfaceTint,
                        borderColor: isDone ? palette.emeraldBorder : palette.borderSoft,
                      },
                    ]}
                  >
                    <AnimatedCheckCircle
                      checked={isDone}
                      size={23}
                      activeColor={palette.emerald}
                      inactiveBorderColor={
                        isSelectedFuture ? palette.borderSoft : palette.blue
                      }
                    />
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.habitCalTitle,
                          { color: isDone ? palette.ink : palette.inkSecondary },
                        ]}
                      >
                        {h.title}
                      </Text>
                      <Text style={[styles.habitCalTag, { color: palette.muted }]}>
                        {freq !== 'daily'
                          ? `${getFrequencyLabelTR(freq)} · `
                          : intervalDays > 1
                          ? `${getIntervalLabelTR(intervalDays)} · `
                          : ''}
                        {h.type === 'routine' ? 'Rutin Zinciri' : h.tag}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.habitCalStatus,
                        {
                          color: isSelectedFuture
                            ? palette.mutedLight
                            : isDone
                            ? palette.emerald
                            : freq !== 'daily'
                            ? palette.blue
                            : palette.rose,
                        },
                      ]}
                    >
                      {isSelectedFuture
                        ? 'Planlı'
                        : isDone
                        ? 'Tamam'
                        : freq !== 'daily'
                        ? 'Bekliyor'
                        : 'Eksik'}
                    </Text>
                  </Pressable>
                );
              })
              )}

              {hiddenHabitDayCount > 0 && (
                <Pressable
                  onPress={() => setFilterModalOpen(true)}
                  style={styles.hiddenHintBtn}
                >
                  <Ionicons name="eye-off-outline" size={12} color={palette.muted} />
                  <Text style={[styles.hiddenHintText, { color: palette.muted }]}>
                    Bu günde {hiddenHabitDayCount} gizli alışkanlık var · Düzenle
                  </Text>
                </Pressable>
              )}
            </View>
          </View>
        </View>
      </ScrollView>

      <CalendarVisibilityModal
        visible={filterModalOpen}
        mode={calendarMode}
        onClose={() => setFilterModalOpen(false)}
      />

      {/* BOTTOM-RIGHT HARMONIZED LIQUID GLASS CALENDAR MODE SWITCHER (Finance <-> Chain) */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          calendarMode === 'finance' ? 'Zincir takvimine geç' : 'Harcama takvimine geç'
        }
        onPress={toggleCalendarMode}
        style={({ pressed }) => [
          styles.modeFabWrap,
          {
            bottom: Math.max(insets.bottom, 12) + 84,
            shadowColor: isDark ? '#007AFF' : '#0D3482',
          },
          pressed && styles.modeFabPressed,
        ]}
      >
        {Platform.OS === 'ios' ? (
          <BlurView
            intensity={65}
            tint={isDark ? 'systemChromeMaterialDark' : 'systemChromeMaterialLight'}
            style={[
              styles.modeFabShell,
              {
                borderColor: isDark
                  ? 'rgba(96, 165, 250, 0.62)'
                  : 'rgba(0, 122, 255, 0.44)',
              },
            ]}
          >
            <LinearGradient
              colors={switcherGradient}
              start={{ x: 0.15, y: 0 }}
              end={{ x: 0.85, y: 1 }}
              style={styles.modeFabGrad}
            >
              <Ionicons
                name={calendarMode === 'finance' ? 'link-outline' : 'wallet-outline'}
                size={24}
                color={isDark ? '#BAE6FD' : '#005CE6'}
              />
            </LinearGradient>
          </BlurView>
        ) : (
          <View
            style={[
              styles.modeFabShell,
              {
                backgroundColor: isDark
                  ? 'rgba(24, 54, 108, 0.94)'
                  : 'rgba(232, 244, 255, 0.96)',
                borderColor: isDark
                  ? 'rgba(96, 165, 250, 0.62)'
                  : 'rgba(0, 122, 255, 0.44)',
              },
            ]}
          >
            <LinearGradient
              colors={switcherGradient}
              start={{ x: 0.15, y: 0 }}
              end={{ x: 0.85, y: 1 }}
              style={styles.modeFabGrad}
            >
              <Ionicons
                name={calendarMode === 'finance' ? 'link-outline' : 'wallet-outline'}
                size={24}
                color={isDark ? '#BAE6FD' : '#005CE6'}
              />
            </LinearGradient>
          </View>
        )}
      </Pressable>
    </LinearGradient>
  );
});

export default function CalendarScreen() {
  const store = useFocusedStore(2);
  return <CalendarScreenContent store={store} />;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 12,
    gap: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    gap: 8,
  },
  screenTitle: {
    fontSize: 26,
    fontFamily: FONTS.pageTitle,
    letterSpacing: -0.5,
  },
  screenSubtitle: {
    fontSize: 13,
    fontFamily: FONTS.bodyMedium,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  countChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 99,
    borderWidth: 1,
  },
  countChipText: {
    fontSize: 12,
    fontFamily: FONTS.bodyBold,
  },
  headerRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  filterIconBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    minWidth: 32,
    height: 30,
    paddingHorizontal: 8,
    borderRadius: 99,
    borderWidth: 1,
  },
  filterCountText: {
    fontSize: 11,
    fontFamily: FONTS.bodyBold,
  },
  hiddenHintBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingTop: 10,
  },
  hiddenHintText: {
    fontSize: 11.5,
    fontFamily: FONTS.bodyMedium,
  },
  calendarShell: {
    borderRadius: 24,
    borderWidth: 1,
    overflow: 'hidden',
  },
  weekdayRow: {
    flexDirection: 'row',
    paddingVertical: 7,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  weekdayLabel: {
    flex: 1,
    textAlign: 'center',
    fontSize: 10,
    fontFamily: FONTS.bodyBold,
    letterSpacing: 0.4,
  },
  weekRow: {
    flexDirection: 'row',
  },
  hiddenPane: {
    display: 'none',
  },
  gridCell: {
    flex: 1,
    height: 64,
    overflow: 'hidden',
    paddingTop: 4,
    paddingHorizontal: 2.5,
    paddingBottom: 3,
    alignItems: 'center',
  },
  dayNumPill: {
    minWidth: 21,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    marginBottom: 3,
  },
  dayNumText: {
    fontSize: 11.5,
    fontFamily: FONTS.bodySemiBold,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  passiveDayNum: {
    fontSize: 11,
    fontFamily: FONTS.bodyMedium,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
    opacity: 0.28,
  },
  cellEvents: {
    width: '100%',
    gap: 2.5,
  },
  eventPill: {
    width: '100%',
    borderRadius: 4,
    paddingHorizontal: 3,
    paddingVertical: 2,
  },
  eventPillText: {
    fontSize: 8.5,
    fontFamily: FONTS.bodyBold,
    lineHeight: 10,
  },
  strikeText: {
    textDecorationLine: 'line-through',
  },
  moreText: {
    fontSize: 8.5,
    fontFamily: FONTS.bodyBold,
    textAlign: 'center',
    marginTop: 1,
  },
  bottomMonthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 18,
    padding: 6,
    borderWidth: 1,
    gap: 8,
  },
  bottomMonthBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 13,
    borderWidth: 1,
    minWidth: 84,
  },
  bottomMonthBtnText: {
    fontSize: 12.5,
    fontFamily: FONTS.bodyBold,
    includeFontPadding: false,
  },
  bottomMonthCurrent: {
    fontSize: 13.5,
    fontFamily: FONTS.displayBold,
    includeFontPadding: false,
    letterSpacing: 0,
    textAlign: 'center',
    flex: 1,
  },
  pressed: {
    opacity: 0.78,
  },
  card: {
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    marginHorizontal: 4,
  },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitle: {
    flexShrink: 1,
    fontSize: 16,
    fontFamily: FONTS.displayBold,
    includeFontPadding: false,
    letterSpacing: 0,
  },
  habitChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
  },
  habitChipText: {
    fontSize: 11,
    fontFamily: FONTS.bodyBold,
  },
  sectionLabel: {
    fontSize: 11,
    fontFamily: FONTS.bodyBold,
    letterSpacing: 0.5,
  },
  recurringRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1,
  },
  recIconBox: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recCheckPress: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recTitle: {
    fontSize: 13,
    fontFamily: FONTS.bodyBold,
  },
  recSub: {
    fontSize: 11,
    marginTop: 1,
    fontVariant: ['tabular-nums'],
  },
  paidBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 99,
  },
  paidBtnText: {
    fontSize: 11,
    fontFamily: FONTS.bodyBold,
  },
  dayExpenseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
  },
  dayExpenseLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  dayExpenseLabel: {
    fontSize: 13,
    fontFamily: FONTS.bodyMedium,
  },
  dayExpenseAmt: {
    fontSize: 13,
    fontFamily: FONTS.bodyBold,
    fontVariant: ['tabular-nums'],
  },
  emptyText: {
    textAlign: 'center',
    fontSize: 12,
    paddingTop: 14,
    paddingBottom: 4,
  },
  habitCalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 11,
    borderRadius: 16,
    borderWidth: 1,
  },
  habitCheck: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  habitCalTitle: {
    fontSize: 13,
    fontFamily: FONTS.bodySemiBold,
  },
  habitCalTag: {
    fontSize: 11,
    marginTop: 1,
  },
  habitCalStatus: {
    fontSize: 11,
    fontFamily: FONTS.bodyBold,
  },
  modeFabWrap: {
    position: 'absolute',
    right: 18,
    zIndex: 35,
    ...Platform.select({
      ios: {
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.24,
        shadowRadius: 14,
      },
      android: {
        elevation: 8,
      },
      default: {
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.22,
        shadowRadius: 14,
      },
    }),
  },
  modeFabPressed: {
    transform: [{ scale: 0.93 }],
  },
  modeFabShell: {
    width: 54,
    height: 54,
    borderRadius: 27,
    overflow: 'hidden',
    borderWidth: 1.8,
  },
  modeFabGrad: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
