import React, {
  startTransition,
  useCallback,
  useDeferredValue,
  useMemo,
  useState,
} from 'react';
import {
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Reanimated, {
  Easing as ReanimatedEasing,
  FadeInDown,
  LinearTransition,
  runOnJS,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { AppText as Text } from '@/components/AppText';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnimatedCheckCircle } from '@/components/AnimatedCheckCircle';
import { SavingsGoalsCard } from '@/components/SavingsGoalsCard';
import { SoftEnterView } from '@/components/SoftEnterView';
import { SoftSegmentedControl } from '@/components/SoftSegmentedControl';
import { SoftSheetModal } from '@/components/SoftSheetModal';
import { useFocusedStore } from '@/hooks/useFocusedStore';
import { useKeyboardScroll } from '@/hooks/useKeyboardScroll';
import { type AppContextValue, useModalStore } from '@/store/AppContext';
import { getCardShadow, type ThemePalette } from '@/theme/colors';
import { FONTS } from '@/theme/typography';
import {
  EXPENSE_CATEGORIES,
  getCategoryById,
  getCurrencyOption,
  type ExpenseCategoryId,
  type ExpenseEntry,
  type IncomeEntry,
  type RecurringPayment,
} from '@/types/app';
import {
  addDays,
  DAYS_SHORT_TR,
  diffDays,
  formatCurrency,
  formatDayMonthTR,
  getWeekOfYear,
  MONTHS_TR,
  parseDateKey,
  formatMoneyEditable,
  parseMoneyInput,
  sanitizeMoneyInput,
  toDateKey,
  toMonthKey,
} from '@/utils/dates';
import { normalizeTR } from '@/utils/profileSearch';
import {
  lockTabPagerDuringVerticalScroll,
  unlockTabPagerAfterVerticalScroll,
} from '@/utils/pagerLock';
import {
  getRecurringInstallmentBadge,
  getRecurringMonthlyEstimate,
  getRecurringScheduleLabel,
  getWeeklyOccurrenceDateKey,
  isRecurringDueOnDate,
  isRecurringExpenseEntry,
  isRecurringIncome,
  isRecurringPaidForPeriod,
} from '@/utils/recurring';

type PeriodView = 'day' | 'week' | 'month';

const FINANCE_LAYOUT = LinearTransition.duration(240).easing(
  ReanimatedEasing.bezier(0.22, 1, 0.36, 1)
);
const FINANCE_ENTER = FadeInDown.duration(210).easing(
  ReanimatedEasing.bezier(0.22, 1, 0.36, 1)
);

const FINANCE_PERIOD_OPTIONS = [
  { id: 'day' as const, label: 'Gün' },
  { id: 'week' as const, label: 'Hafta' },
  { id: 'month' as const, label: 'Ay' },
];

interface IncomeBarCardProps {
  currencySymbol: string;
  monthLabel: string;
  monthlyIncome: number;
  monthlyExpense: number;
  monthlySavings: number;
  monthlyBalance: number;
  palette: ThemePalette;
  cardShadow: ReturnType<typeof getCardShadow>;
  fmtMoney: (val: number) => string;
  onAddIncome: (params: { amount: number; title: string; date?: string }) => void;
  selectedDateKey: string;
  onOpenIncomeHistory: () => void;
}

/**
 * Isolated memoized MONTHLY income & savings quick-add bar:
 * Keystrokes and hide/show balance toggles NEVER re-render charts, expenses, or recurring lists!
 */
const IncomeBarCard = React.memo(function IncomeBarCard({
  currencySymbol,
  monthLabel,
  monthlyIncome,
  monthlyExpense,
  monthlySavings,
  monthlyBalance,
  palette,
  cardShadow,
  fmtMoney,
  onAddIncome,
  selectedDateKey,
  onOpenIncomeHistory,
}: IncomeBarCardProps) {
  const [incomeAmount, setIncomeAmount] = useState('');
  const [incomeTitle, setIncomeTitle] = useState('');
  const [hideIncomeValues, setHideIncomeValues] = useState(false);

  const handleQuickAddIncome = useCallback(() => {
    const amount = parseMoneyInput(incomeAmount);
    if (!amount || amount <= 0) return;
    onAddIncome({
      amount,
      title: incomeTitle.trim() || 'Gelir',
      date: selectedDateKey,
    });
    setIncomeAmount('');
    setIncomeTitle('');
    Keyboard.dismiss();
  }, [incomeAmount, incomeTitle, onAddIncome, selectedDateKey]);

  return (
    <View style={styles.incomeBlock}>
      <View
        style={[
          styles.incomeRowBar,
          cardShadow,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <View style={[styles.currencyBadge, { backgroundColor: palette.blueSoft }]}>
          <Text
            rawAndroidText
            style={[
              styles.currencyBadgeText,
              { color: palette.blue, fontSize: currencySymbol.length > 2 ? 10 : 15 },
            ]}
          >
            {currencySymbol}
          </Text>
        </View>
        <TextInput
          value={incomeAmount}
          onChangeText={(t) => setIncomeAmount(sanitizeMoneyInput(t))}
          keyboardType="decimal-pad"
          placeholder="Tutar"
          placeholderTextColor={palette.mutedLight}
          style={[styles.incomeAmountInput, { color: palette.ink }]}
          returnKeyType="done"
          onSubmitEditing={handleQuickAddIncome}
        />
        <View style={[styles.incomeBarDivider, { backgroundColor: palette.border }]} />
        <TextInput
          value={incomeTitle}
          onChangeText={setIncomeTitle}
          placeholder="Kaynak"
          placeholderTextColor={palette.mutedLight}
          style={[
            styles.incomeTitleInput,
            { backgroundColor: palette.surfaceTint, color: palette.inkSecondary },
          ]}
          returnKeyType="done"
          onSubmitEditing={handleQuickAddIncome}
        />
        <Pressable
          onPress={handleQuickAddIncome}
          style={({ pressed }) => [
            styles.incomeAddBtn,
            { backgroundColor: palette.emerald },
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.incomeAddBtnText}>+ Gelir</Text>
        </Pressable>
      </View>

      {(monthlyIncome > 0 || monthlyExpense > 0 || monthlySavings > 0) && (
        <View style={styles.incomeSummaryLine}>
          <View style={[styles.incomeSummaryLeft, { flexWrap: 'wrap' }]}>
            <View style={[styles.monthChipBadge, { backgroundColor: palette.blueSoft }]}>
              <Text style={[styles.monthChipText, { color: palette.blue }]}>
                {monthLabel}
              </Text>
            </View>
            <Pressable
              onPress={onOpenIncomeHistory}
              hitSlop={6}
              style={({ pressed }) => [styles.incomeHistoryTap, pressed && styles.pressed]}
            >
              <Text style={[styles.incomeSummaryLabel, { color: palette.muted }]}>
                Gelir:{' '}
                <Text style={[styles.incomeSummaryVal, { color: palette.emerald }]}>
                  {hideIncomeValues ? '•••••' : fmtMoney(monthlyIncome)}
                </Text>
              </Text>
              <Ionicons name="chevron-down" size={12} color={palette.emerald} />
            </Pressable>
            {monthlySavings > 0 && (
              <>
                <View style={[styles.incomeSummaryDot, { backgroundColor: palette.mutedLight }]} />
                <Text style={[styles.incomeSummaryLabel, { color: palette.muted }]}>
                  Birikim:{' '}
                  <Text style={[styles.incomeSummaryVal, { color: palette.blue }]}>
                    {hideIncomeValues ? '•••••' : fmtMoney(monthlySavings)}
                  </Text>
                </Text>
              </>
            )}
            <View style={[styles.incomeSummaryDot, { backgroundColor: palette.mutedLight }]} />
            <Text style={[styles.incomeSummaryLabel, { color: palette.muted }]}>
              Kalan:{' '}
              <Text
                style={[
                  styles.incomeSummaryVal,
                  { color: monthlyBalance < 0 ? palette.rose : palette.ink },
                ]}
              >
                {hideIncomeValues ? '•••••' : fmtMoney(monthlyBalance)}
              </Text>
            </Text>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              hideIncomeValues ? 'Toplam ve kalanı göster' : 'Toplam ve kalanı gizle'
            }
            onPress={() => setHideIncomeValues((v) => !v)}
            hitSlop={8}
            style={({ pressed }) => [styles.hideBalanceBtn, pressed && styles.pressed]}
          >
            <Ionicons
              name={hideIncomeValues ? 'eye-off-outline' : 'eye-outline'}
              size={16}
              color={palette.muted}
            />
          </Pressable>
        </View>
      )}
    </View>
  );
});

const FinanceScreenContent = React.memo(function FinanceScreenContent({
  store,
}: {
  store: AppContextValue;
}) {
  const insets = useSafeAreaInsets();
  const { scrollViewRef, keyboardHeight, handleScroll, scheduleFocusScroll } =
    useKeyboardScroll(28);
  const {
    state,
    palette,
    todayKey: storeTodayKey,
    lastAddedId,
    addIncome,
    updateIncome,
    deleteIncome,
    deleteExpense,
    deleteRecurringPayment,
    toggleRecurringPaid,
    setMonthlyBudget,
    setCategoryBudget,
    addSavingsGoal,
    depositSavingsGoal,
    updateSavingsGoal,
    deleteSavingsGoal,
  } = store;
  const { openRecurringModal, openExpenseModal } = useModalStore();

  const handleToggleRecurringPaid = useCallback(
    (recurringId: string, monthKey: string, dateKey?: string) => {
      startTransition(() => {
        toggleRecurringPaid(recurringId, monthKey, dateKey);
      });
    },
    [toggleRecurringPaid]
  );

  const handleDeleteExpense = useCallback(
    (expenseId: string) => {
      startTransition(() => {
        deleteExpense(expenseId);
      });
    },
    [deleteExpense]
  );

  const [period, setPeriod] = useState<PeriodView>('day');
  const [dayOffset, setDayOffset] = useState(0);
  const [monthExpensesExpanded, setMonthExpensesExpanded] = useState(false);
  const [expenseSearch, setExpenseSearch] = useState('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<
    ExpenseCategoryId | 'all'
  >('all');
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [incomeHistoryOpen, setIncomeHistoryOpen] = useState(false);
  const [incomeHistoryScope, setIncomeHistoryScope] = useState<'month' | 'all'>('month');
  const [editingIncomeId, setEditingIncomeId] = useState<string | null>(null);
  const [editIncomeTitle, setEditIncomeTitle] = useState('');
  const [editIncomeAmount, setEditIncomeAmount] = useState('');
  const [inlineEditIncomeId, setInlineEditIncomeId] = useState<string | null>(null);
  const [inlineEditIncomeTitle, setInlineEditIncomeTitle] = useState('');
  const [inlineEditIncomeAmount, setInlineEditIncomeAmount] = useState('');
  const [monthIncomesExpanded, setMonthIncomesExpanded] = useState(false);
  const [monthlyBudgetInput, setMonthlyBudgetInput] = useState('');
  const [catBudgetInputs, setCatBudgetInputs] = useState<
    Partial<Record<ExpenseCategoryId, string>>
  >({});
  const [expandedParentIds, setExpandedParentIds] = useState<Record<string, boolean>>({
    r_yt: true,
  });

  const currencySymbol = getCurrencyOption(state.currency).symbol;
  const expenseCategories = useMemo(
    () =>
      state.expenseCategories && state.expenseCategories.length > 0
        ? state.expenseCategories
        : EXPENSE_CATEGORIES,
    [state.expenseCategories]
  );
  const fmtMoney = useCallback(
    (val: number) => formatCurrency(val, state.currency),
    [state.currency]
  );

  const cardShadow = useMemo(() => getCardShadow(palette.mode), [palette.mode]);
  const today = useMemo(() => parseDateKey(storeTodayKey), [storeTodayKey]);
  const selectedDate = useMemo(() => addDays(today, dayOffset), [today, dayOffset]);
  const selectedKey = toDateKey(selectedDate);

  // Build Parent -> Children tree for Sabit Ödemeler
  const currentMonthKey = toMonthKey(today.getFullYear(), today.getMonth());
  const selectedMonthKey = toMonthKey(selectedDate.getFullYear(), selectedDate.getMonth());
  const selectedMonthLabel = MONTHS_TR[selectedDate.getMonth()];

  // Monthly financial summary for selectedMonthKey (never mixes old months' cumulative totals!)
  const { monthlyIncome, monthlyExpense, monthlySavings, monthlyBalance } = useMemo(() => {
    let incSum = 0;
    for (let i = 0; i < state.incomes.length; i += 1) {
      if (state.incomes[i].date.startsWith(selectedMonthKey)) {
        incSum += state.incomes[i].amount;
      }
    }
    let expSum = 0;
    for (let i = 0; i < state.expenses.length; i += 1) {
      if (state.expenses[i].date.startsWith(selectedMonthKey)) {
        expSum += state.expenses[i].amount;
      }
    }
    let savNet = 0;
    let savDeducted = 0;
    const txs = state.savingsTransactions ?? [];
    for (let i = 0; i < txs.length; i += 1) {
      const tx = txs[i];
      if (tx.date.startsWith(selectedMonthKey)) {
        savNet += tx.amount;
        if (tx.deductFromBalance) {
          savDeducted += tx.amount;
        }
      }
    }
    return {
      monthlyIncome: incSum,
      monthlyExpense: expSum,
      monthlySavings: Math.max(0, savNet),
      monthlyBalance: incSum - expSum - savDeducted,
    };
  }, [state.incomes, state.expenses, state.savingsTransactions, selectedMonthKey]);

  const displayedIncomes = useMemo(
    () =>
      incomeHistoryScope === 'month'
        ? state.incomes.filter((i) => i.date.startsWith(selectedMonthKey))
        : state.incomes,
    [state.incomes, incomeHistoryScope, selectedMonthKey]
  );
  const displayedIncomesTotal = useMemo(
    () => displayedIncomes.reduce((s, i) => s + i.amount, 0),
    [displayedIncomes]
  );

  // Routine-like checkable recurring payments due on the selected day (weekly + monthly)
  const dueRecurringForDay = useMemo(
    () => state.recurringPayments.filter((r) => isRecurringDueOnDate(r, selectedDate)),
    [state.recurringPayments, selectedDate]
  );

  const parentTitleById = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of state.recurringPayments) {
      if (!r.parentId) map.set(r.id, r.title);
    }
    return map;
  }, [state.recurringPayments]);

  const activeRecurringLeafCount = useMemo(
    () => state.recurringPayments.filter((r) => r.amount > 0).length,
    [state.recurringPayments]
  );

  const recurringTree = useMemo(() => {
    const childrenMap = new Map<string, RecurringPayment[]>();
    const parents: RecurringPayment[] = [];
    state.recurringPayments.forEach((r) => {
      if (r.parentId) {
        const list = childrenMap.get(r.parentId);
        if (list) list.push(r);
        else childrenMap.set(r.parentId, [r]);
      } else {
        parents.push(r);
      }
    });
    return parents
      .map((parent) => {
        const children = (childrenMap.get(parent.id) ?? []).sort(
          (a, b) => a.dayOfMonth - b.dayOfMonth
        );
        const groupTotal =
          getRecurringMonthlyEstimate(parent) +
          children.reduce((sum, c) => sum + getRecurringMonthlyEstimate(c), 0);
        return { parent, children, groupTotal };
      })
      .filter(({ parent, children }) => parent.amount > 0 || children.length > 0)
      .sort((a, b) => (b.children.length > 0 ? 1 : 0) - (a.children.length > 0 ? 1 : 0));
  }, [state.recurringPayments]);

  const totalRecurringMonthly = useMemo(
    () =>
      state.recurringPayments
        .filter((r) => !isRecurringIncome(r))
        .reduce((s, r) => s + getRecurringMonthlyEstimate(r), 0),
    [state.recurringPayments]
  );

  const totalRecurringIncomeMonthly = useMemo(
    () =>
      state.recurringPayments
        .filter((r) => isRecurringIncome(r))
        .reduce((s, r) => s + getRecurringMonthlyEstimate(r), 0),
    [state.recurringPayments]
  );

  const toggleExpandParent = useCallback((id: string) => {
    setExpandedParentIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  // Pre-index expenses by date key AND by month key (YYYY-MM) in a single O(N) pass!
  const { expensesByDate, expensesByMonth } = useMemo(() => {
    const byDate = new Map<string, ExpenseEntry[]>();
    const byMonth = new Map<string, ExpenseEntry[]>();
    for (let i = 0; i < state.expenses.length; i += 1) {
      const e = state.expenses[i];
      const dateArr = byDate.get(e.date);
      if (dateArr) dateArr.push(e);
      else byDate.set(e.date, [e]);

      const mk = e.date.slice(0, 7);
      const monthArr = byMonth.get(mk);
      if (monthArr) monthArr.push(e);
      else byMonth.set(mk, [e]);
    }
    return { expensesByDate: byDate, expensesByMonth: byMonth };
  }, [state.expenses]);

  // Pre-index incomes by date key AND month key in a single O(N) pass for Bugünün/Haftanın/Ayın Gelirleri
  const { incomesByDate, incomesByMonth } = useMemo(() => {
    const byDate = new Map<string, IncomeEntry[]>();
    const byMonth = new Map<string, IncomeEntry[]>();
    for (let i = 0; i < state.incomes.length; i += 1) {
      const inc = state.incomes[i];
      const dateArr = byDate.get(inc.date);
      if (dateArr) dateArr.push(inc);
      else byDate.set(inc.date, [inc]);

      const mk = inc.date.slice(0, 7);
      const monthArr = byMonth.get(mk);
      if (monthArr) monthArr.push(inc);
      else byMonth.set(mk, [inc]);
    }
    return { incomesByDate: byDate, incomesByMonth: byMonth };
  }, [state.incomes]);

  // Build 7-day window ending on selectedDate's week (Mon..Sun containing selectedDate)
  const weekDays = useMemo(() => {
    const weekdayMon0 = (selectedDate.getDay() + 6) % 7;
    const monday = addDays(selectedDate, -weekdayMon0);
    const todayKey = toDateKey(today);
    return Array.from({ length: 7 }, (_, i) => {
      const d = addDays(monday, i);
      const key = toDateKey(d);
      const list = expensesByDate.get(key) ?? [];
      let sum = 0;
      for (let j = 0; j < list.length; j += 1) sum += list[j].amount;
      return {
        date: d,
        key,
        label: DAYS_SHORT_TR[d.getDay()],
        total: sum,
        isSelected: key === selectedKey,
        isToday: key === todayKey,
      };
    });
  }, [selectedDate, selectedKey, expensesByDate, today]);

  // Recurring items due during the currently selected week (for Hafta view)
  const dueRecurringForWeek = useMemo(() => {
    const items: { rec: RecurringPayment; date: Date; dateKey: string; monthKey: string }[] = [];
    for (const wd of weekDays) {
      const mk = toMonthKey(wd.date.getFullYear(), wd.date.getMonth());
      for (const rec of state.recurringPayments) {
        if (isRecurringDueOnDate(rec, wd.date)) {
          items.push({ rec, date: wd.date, dateKey: wd.key, monthKey: mk });
        }
      }
    }
    return items;
  }, [weekDays, state.recurringPayments]);

  // Incomes scoped strictly to the chosen period (Day / Week / Month)
  const scopedIncomes = useMemo(() => {
    if (period === 'day') {
      return incomesByDate.get(selectedKey) ?? [];
    }
    if (period === 'week') {
      const list: IncomeEntry[] = [];
      weekDays.forEach((w) => {
        const items = incomesByDate.get(w.key);
        if (items) list.push(...items);
      });
      return list;
    }
    return incomesByMonth.get(selectedMonthKey) ?? [];
  }, [period, incomesByDate, incomesByMonth, selectedKey, selectedMonthKey, weekDays]);

  const scopedIncomesTotal = useMemo(
    () => scopedIncomes.reduce((s, i) => s + i.amount, 0),
    [scopedIncomes]
  );
  const isMonthIncomesExpandable = period === 'month' && scopedIncomes.length > 5;
  const displayedScopedIncomes =
    isMonthIncomesExpandable && !monthIncomesExpanded
      ? scopedIncomes.slice(0, 5)
      : scopedIncomes;

  // Month 4-week bars using O(month_size) lookup instead of full-history scan
  const monthBuckets = useMemo(() => {
    const buckets = [
      { label: '1.H', total: 0 },
      { label: '2.H', total: 0 },
      { label: '3.H', total: 0 },
      { label: '4.H', total: 0 },
    ];
    const monthItems = expensesByMonth.get(selectedMonthKey) ?? [];
    for (let i = 0; i < monthItems.length; i += 1) {
      const e = monthItems[i];
      const dayNum = Number(e.date.slice(8, 10)) || 1;
      const idx = Math.min(3, Math.floor((dayNum - 1) / 7));
      buckets[idx].total += e.amount;
    }
    return buckets;
  }, [expensesByMonth, selectedMonthKey]);

  // Expenses scoped strictly to the chosen period (O(1) in Day & Month mode!)
  const scopedExpenses = useMemo(() => {
    if (period === 'day') {
      return expensesByDate.get(selectedKey) ?? [];
    }
    if (period === 'week') {
      const list: ExpenseEntry[] = [];
      weekDays.forEach((w) => {
        const items = expensesByDate.get(w.key);
        if (items) list.push(...items);
      });
      return list;
    }
    return expensesByMonth.get(selectedMonthKey) ?? [];
  }, [period, expensesByDate, expensesByMonth, selectedKey, selectedMonthKey, weekDays]);

  const scopedTotal = useMemo(
    () => scopedExpenses.reduce((s, e) => s + e.amount, 0),
    [scopedExpenses]
  );

  // Month-over-Month (MoM) spending delta badge for Month view
  const prevMonthDelta = useMemo(() => {
    if (period !== 'month') return null;
    const prevDate = new Date(selectedDate.getFullYear(), selectedDate.getMonth() - 1, 1);
    const prevKey = toMonthKey(prevDate.getFullYear(), prevDate.getMonth());
    const prevItems = expensesByMonth.get(prevKey) ?? [];
    const prevTotal = prevItems.reduce((s, e) => s + e.amount, 0);
    if (prevTotal <= 0) return null;
    const pct = Math.round(((scopedTotal - prevTotal) / prevTotal) * 100);
    return { pct, prevTotal };
  }, [period, selectedDate, expensesByMonth, scopedTotal]);

  const weekTotal = useMemo(
    () => weekDays.reduce((s, w) => s + w.total, 0),
    [weekDays]
  );
  const weekDailyAvg = Math.round((weekTotal / 7) * 100) / 100;

  // Category breakdown for Week / Month summary
  const categoryBreakdown = useMemo(() => {
    const map = new Map<ExpenseCategoryId, number>();
    scopedExpenses.forEach((e) => {
      map.set(e.category, (map.get(e.category) ?? 0) + e.amount);
    });
    return Array.from(map.entries())
      .map(([catId, total]) => ({
        cat: getCategoryById(catId, expenseCategories),
        total,
        pct: scopedTotal > 0 ? Math.round((total / scopedTotal) * 100) : 0,
      }))
      .sort((a, b) => b.total - a.total);
  }, [scopedExpenses, scopedTotal, expenseCategories]);

  const weekOfYear = getWeekOfYear(selectedDate);
  const weeksInSelectedMonth = Math.ceil(
    new Date(selectedDate.getFullYear(), selectedDate.getMonth() + 1, 0).getDate() / 7
  );

  const periodSubtitle =
    period === 'day'
      ? dayOffset === 0
        ? `Bugün · ${formatDayMonthTR(selectedDate)} · ${weekOfYear}. Hafta`
        : dayOffset === -1
        ? `Dün · ${formatDayMonthTR(selectedDate)} · ${weekOfYear}. Hafta`
        : `${formatDayMonthTR(selectedDate)} · ${weekOfYear}. Hafta`
      : period === 'week'
      ? `${MONTHS_TR[selectedDate.getMonth()]} · ${weekOfYear}. Hafta (${formatDayMonthTR(weekDays[0].date)} – ${formatDayMonthTR(weekDays[6].date)})`
      : `${MONTHS_TR[selectedDate.getMonth()]} ${selectedDate.getFullYear()} · ${weeksInSelectedMonth} Hafta`;

  const maxWeekBar = Math.max(1, ...weekDays.map((d) => d.total));
  const maxMonthBar = Math.max(1, ...monthBuckets.map((b) => b.total));

  const stepPeriod = useCallback(
    (dir: -1 | 1) => {
      if (period === 'day') setDayOffset((p) => p + dir);
      else if (period === 'week') setDayOffset((p) => p + dir * 7);
      else {
        setMonthExpensesExpanded(false);
        const nextMonthDate = new Date(
          selectedDate.getFullYear(),
          selectedDate.getMonth() + dir,
          Math.min(selectedDate.getDate(), 28)
        );
        setDayOffset(diffDays(nextMonthDate, today));
      }
    },
    [period, selectedDate, today]
  );

  // Native RNGH swipe ONLY on Finance period nav bar (< Önceki | ... | Sonraki >)
  const financeNavGesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-14, 14])
        .failOffsetY([-18, 18])
        .onEnd((e) => {
          'worklet';
          if (e.translationX < -28 || e.velocityX < -350) {
            runOnJS(stepPeriod)(1);
          } else if (e.translationX > 28 || e.velocityX > 350) {
            runOnJS(stepPeriod)(-1);
          }
        }),
    [stepPeriod]
  );

  // Current month budget status & >=80% / >=100% soft warnings
  const currentMonthExpenses = useMemo(
    () => expensesByMonth.get(currentMonthKey) ?? [],
    [expensesByMonth, currentMonthKey]
  );
  const currentMonthTotal = useMemo(
    () => currentMonthExpenses.reduce((s, e) => s + e.amount, 0),
    [currentMonthExpenses]
  );
  const budgetStatus = useMemo(() => {
    const monthlyLimit = state.monthlyBudget ?? 0;
    const monthlyPct =
      monthlyLimit > 0 ? Math.round((currentMonthTotal / monthlyLimit) * 100) : 0;

    const catBudgets = state.categoryBudgets ?? {};
    const catSpendMap = new Map<ExpenseCategoryId, number>();
    for (let i = 0; i < currentMonthExpenses.length; i += 1) {
      const e = currentMonthExpenses[i];
      catSpendMap.set(e.category, (catSpendMap.get(e.category) ?? 0) + e.amount);
    }

    const catAlerts: {
      catId: ExpenseCategoryId;
      label: string;
      spent: number;
      limit: number;
      pct: number;
    }[] = [];
    for (const cat of expenseCategories) {
      const lim = catBudgets[cat.id];
      if (!lim || lim <= 0) continue;
      const spent = catSpendMap.get(cat.id) ?? 0;
      const pct = Math.round((spent / lim) * 100);
      if (pct >= 80) {
        catAlerts.push({ catId: cat.id, label: cat.label, spent, limit: lim, pct });
      }
    }
    catAlerts.sort((a, b) => b.pct - a.pct);

    const hasAnyLimit =
      monthlyLimit > 0 ||
      Object.values(catBudgets).some((v) => typeof v === 'number' && v > 0);
    return { monthlyLimit, monthlyPct, catAlerts, hasAnyLimit };
  }, [
    state.monthlyBudget,
    state.categoryBudgets,
    currentMonthTotal,
    currentMonthExpenses,
    expenseCategories,
  ]);

  const openBudgetModal = useCallback(() => {
    setMonthlyBudgetInput(
      state.monthlyBudget ? formatMoneyEditable(state.monthlyBudget) : ''
    );
    const nextCats: Partial<Record<ExpenseCategoryId, string>> = {};
    const saved = state.categoryBudgets ?? {};
    for (const cat of expenseCategories) {
      if (saved[cat.id]) nextCats[cat.id] = formatMoneyEditable(saved[cat.id]!);
    }
    setCatBudgetInputs(nextCats);
    setBudgetModalOpen(true);
  }, [state.monthlyBudget, state.categoryBudgets, expenseCategories]);

  const handleSaveBudgets = useCallback(() => {
    const parsedMonthly = parseMoneyInput(monthlyBudgetInput);
    setMonthlyBudget(parsedMonthly > 0 ? parsedMonthly : undefined);
    for (const cat of expenseCategories) {
      const raw = catBudgetInputs[cat.id] ?? '';
      const parsed = parseMoneyInput(raw);
      setCategoryBudget(cat.id, parsed > 0 ? parsed : undefined);
    }
    setBudgetModalOpen(false);
  }, [monthlyBudgetInput, catBudgetInputs, setMonthlyBudget, setCategoryBudget, expenseCategories]);

  // Month view search & category filter (deferred search keeps keyboard 120fps)
  const deferredExpenseSearch = useDeferredValue(expenseSearch);
  // Auto-fallback to 'all' if the previously selected custom category was deleted in Profile
  const effectiveCategoryFilter: ExpenseCategoryId | 'all' =
    selectedCategoryFilter !== 'all' &&
    expenseCategories.some((c) => c.id === selectedCategoryFilter)
      ? selectedCategoryFilter
      : 'all';
  const isMonthFilterActive =
    period === 'month' &&
    (deferredExpenseSearch.trim().length > 0 || effectiveCategoryFilter !== 'all');

  const filteredScopedExpenses = useMemo(() => {
    if (period !== 'month') return scopedExpenses;
    const q = normalizeTR(deferredExpenseSearch);
    return scopedExpenses.filter((ex) => {
      if (effectiveCategoryFilter !== 'all' && ex.category !== effectiveCategoryFilter) {
        return false;
      }
      if (q) {
        const catLabel = normalizeTR(getCategoryById(ex.category, expenseCategories).label);
        return normalizeTR(ex.title).includes(q) || catLabel.includes(q);
      }
      return true;
    });
  }, [period, scopedExpenses, deferredExpenseSearch, effectiveCategoryFilter, expenseCategories]);

  const isMonthExpandable =
    period === 'month' && !isMonthFilterActive && filteredScopedExpenses.length > 5;
  const isMonthCollapsed = isMonthExpandable && !monthExpensesExpanded;
  const displayedExpenses = isMonthCollapsed
    ? filteredScopedExpenses.slice(0, 5)
    : filteredScopedExpenses;
  const sixthFadeExpense = isMonthCollapsed ? filteredScopedExpenses[5] : null;
  const fadeOverlayColors = useMemo<readonly [string, string, string]>(
    () =>
      palette.mode === 'dark'
        ? ['rgba(24, 28, 36, 0.08)', 'rgba(24, 28, 36, 0.80)', '#181C24']
        : ['rgba(255, 255, 255, 0.08)', 'rgba(255, 255, 255, 0.80)', '#FFFFFF'],
    [palette.mode]
  );

  return (
    <LinearGradient
      colors={[palette.bgGradientTop, palette.bg, palette.bgGradientBottom]}
      style={styles.screen}
    >
      <ScrollView
        ref={scrollViewRef}
        showsVerticalScrollIndicator={false}
        directionalLockEnabled
        nestedScrollEnabled
        onScrollBeginDrag={lockTabPagerDuringVerticalScroll}
        onScrollEndDrag={unlockTabPagerAfterVerticalScroll}
        onMomentumScrollEnd={unlockTabPagerAfterVerticalScroll}
        keyboardShouldPersistTaps="handled"
        onScroll={handleScroll}
        scrollEventThrottle={32}
        onTouchEnd={scheduleFocusScroll}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: Math.max(insets.top, 12) + 12,
            paddingBottom:
              keyboardHeight > 0
                ? keyboardHeight + 28
                : Math.max(insets.bottom, 12) + 79,
          },
        ]}
      >
        {/* Minimal Header + Budget Limit Button */}
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.screenTitle, { color: palette.ink }]}>Cüzdan</Text>
            <Text style={[styles.screenSubtitle, { color: palette.muted }]}>
              {periodSubtitle}
            </Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              onPress={openBudgetModal}
              style={[
                styles.overviewToggle,
                {
                  backgroundColor: budgetStatus.hasAnyLimit
                    ? palette.emeraldBg
                    : palette.surfaceSoft,
                  borderColor: budgetStatus.hasAnyLimit
                    ? palette.emeraldBorder
                    : palette.border,
                },
              ]}
            >
              <Ionicons
                name="shield-checkmark-outline"
                size={14}
                color={budgetStatus.hasAnyLimit ? palette.emerald : palette.inkSecondary}
              />
              <Text
                style={[
                  styles.overviewToggleText,
                  {
                    color: budgetStatus.hasAnyLimit
                      ? palette.emerald
                      : palette.inkSecondary,
                  },
                ]}
              >
                Limit
              </Text>
            </Pressable>
          </View>
        </View>

        {/* TOP 1-ROW MONTHLY INCOME & SAVINGS BAR */}
        <IncomeBarCard
          currencySymbol={currencySymbol}
          monthLabel={selectedMonthLabel}
          monthlyIncome={monthlyIncome}
          monthlyExpense={monthlyExpense}
          monthlySavings={monthlySavings}
          monthlyBalance={monthlyBalance}
          palette={palette}
          cardShadow={cardShadow}
          fmtMoney={fmtMoney}
          onAddIncome={addIncome}
          selectedDateKey={selectedKey}
          onOpenIncomeHistory={() => {
            setEditingIncomeId(null);
            setIncomeHistoryScope('month');
            setIncomeHistoryOpen(true);
          }}
        />

        {/* MONTHLY & CATEGORY BUDGET PROGRESS / SOFT WARNING (>=80% amber, >=100% rose) */}
        {(budgetStatus.monthlyLimit > 0 || budgetStatus.catAlerts.length > 0) && (
          <Pressable
            onPress={openBudgetModal}
            style={[
              styles.budgetBanner,
              cardShadow,
              {
                backgroundColor:
                  budgetStatus.monthlyPct >= 100
                    ? palette.roseSoft
                    : budgetStatus.monthlyPct >= 80
                    ? palette.amberBg
                    : palette.surface,
                borderColor:
                  budgetStatus.monthlyPct >= 100
                    ? palette.rose
                    : budgetStatus.monthlyPct >= 80
                    ? palette.amberBorder
                    : palette.border,
              },
            ]}
          >
            {budgetStatus.monthlyLimit > 0 && (
              <View style={{ gap: 6 }}>
                <View style={styles.budgetBannerTop}>
                  <View style={styles.catBreakLeft}>
                    <Ionicons
                      name={
                        budgetStatus.monthlyPct >= 80
                          ? 'alert-circle'
                          : 'shield-checkmark-outline'
                      }
                      size={15}
                      color={
                        budgetStatus.monthlyPct >= 100
                          ? palette.rose
                          : budgetStatus.monthlyPct >= 80
                          ? palette.amberText
                          : palette.emerald
                      }
                    />
                    <Text style={[styles.budgetBannerTitle, { color: palette.ink }]}>
                      Aylık Bütçe Limiti
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.budgetBannerPct,
                      {
                        color:
                          budgetStatus.monthlyPct >= 100
                            ? palette.rose
                            : budgetStatus.monthlyPct >= 80
                            ? palette.amberText
                            : palette.blue,
                      },
                    ]}
                  >
                    {fmtMoney(currentMonthTotal)} / {fmtMoney(budgetStatus.monthlyLimit)} (%
                    {budgetStatus.monthlyPct})
                  </Text>
                </View>
                <View style={[styles.catBarTrack, { backgroundColor: palette.surfaceSoft }]}>
                  <View
                    style={[
                      styles.catBarFill,
                      {
                        width: `${Math.min(100, budgetStatus.monthlyPct)}%`,
                        backgroundColor:
                          budgetStatus.monthlyPct >= 100
                            ? palette.rose
                            : budgetStatus.monthlyPct >= 80
                            ? palette.amberText
                            : palette.emerald,
                      },
                    ]}
                  />
                </View>
              </View>
            )}

            {budgetStatus.catAlerts.length > 0 && (
              <View style={styles.catAlertsWrap}>
                {budgetStatus.catAlerts.map((alert) => {
                  const isOver = alert.pct >= 100;
                  return (
                    <View
                      key={alert.catId}
                      style={[
                        styles.catAlertChip,
                        {
                          backgroundColor: isOver ? palette.roseSoft : palette.amberBg,
                          borderColor: isOver ? palette.rose : palette.amberBorder,
                        },
                      ]}
                    >
                      <Ionicons
                        name="warning-outline"
                        size={12}
                        color={isOver ? palette.rose : palette.amberText}
                      />
                      <Text
                        style={[
                          styles.catAlertText,
                          { color: isOver ? palette.rose : palette.amberText },
                        ]}
                      >
                        {alert.label}: {fmtMoney(alert.spent)} / {fmtMoney(alert.limit)} (%
                        {alert.pct})
                      </Text>
                    </View>
                  );
                })}
              </View>
            )}
          </Pressable>
        )}

        {/* SCREEN TIME STYLE PERIOD SWITCHER: Gün | Hafta | Ay */}
        <View
          style={[
            styles.card,
            cardShadow,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <SoftSegmentedControl
            options={FINANCE_PERIOD_OPTIONS}
            value={period}
            onChange={(next) => {
              setPeriod(next);
              setMonthExpensesExpanded(false);
            }}
            fontSize={12.5}
            style={styles.periodSegmentWrap}
          />

          {/* Period Metric Hero (Prev/Next moved below chart for one-handed UX) */}
          <View style={styles.metricRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.metricCaption, { color: palette.muted }]}>
                {period === 'day'
                  ? `Günlük Harcama · ${MONTHS_TR[selectedDate.getMonth()]} ${weekOfYear}. Hafta`
                  : period === 'week'
                  ? `${MONTHS_TR[selectedDate.getMonth()]} · ${weekOfYear}. Hafta Toplamı`
                  : `${MONTHS_TR[selectedDate.getMonth()]} Aylık Toplam`}
              </Text>
              <Text style={[styles.metricHero, { color: palette.ink }]}>
                {fmtMoney(scopedTotal)}
              </Text>
              <Text style={[styles.metricSub, { color: palette.blue }]}>
                {period === 'day'
                  ? `Haftalık günlük ort. ${fmtMoney(weekDailyAvg)}`
                  : period === 'week'
                  ? `Günlük ortalama ${fmtMoney(weekDailyAvg)}`
                  : `${scopedExpenses.length} işlem kaydedildi`}
              </Text>
              {prevMonthDelta !== null && (
                <View
                  style={[
                    styles.momDeltaPill,
                    {
                      backgroundColor:
                        prevMonthDelta.pct <= 0 ? palette.emeraldBg : palette.amberBg,
                      borderColor:
                        prevMonthDelta.pct <= 0
                          ? palette.emeraldBorder
                          : palette.amberBorder,
                    },
                  ]}
                >
                  <Ionicons
                    name={prevMonthDelta.pct <= 0 ? 'trending-down' : 'trending-up'}
                    size={12}
                    color={prevMonthDelta.pct <= 0 ? palette.emerald : palette.amberText}
                  />
                  <Text
                    style={[
                      styles.momDeltaText,
                      {
                        color:
                          prevMonthDelta.pct <= 0 ? palette.emerald : palette.amberText,
                      },
                    ]}
                  >
                    {prevMonthDelta.pct === 0
                      ? 'Geçen ayla aynı seviyede'
                      : prevMonthDelta.pct < 0
                      ? `Geçen aya göre %${Math.abs(prevMonthDelta.pct)} daha az`
                      : `Geçen aya göre +%${prevMonthDelta.pct} daha fazla`}
                  </Text>
                </View>
              )}
            </View>
          </View>

          {/* Interactive Bar Chart (Screen Time style) */}
          {period !== 'month' ? (
            <View style={styles.chartWrap}>
              <View style={[styles.chartPlot, { borderBottomColor: palette.borderSoft }]}>
                {weekDays.map((bar) => {
                  const pct = bar.total > 0 ? Math.max(10, Math.round((bar.total / maxWeekBar) * 100)) : 4;
                  const highlighted = period === 'day' ? bar.isSelected : bar.total > 0;
                  return (
                    <Pressable
                      key={bar.key}
                      onPress={() => {
                        const diff = Math.round(
                          (bar.date.getTime() - today.getTime()) / 86400000
                        );
                        setDayOffset(diff);
                        setPeriod('day');
                      }}
                      style={styles.barCol}
                    >
                      <View style={styles.barTrack}>
                        <View
                          style={[
                            styles.barFill,
                            {
                              height: `${pct}%`,
                              backgroundColor: highlighted
                                ? palette.blue
                                : palette.blueSoft,
                              opacity: bar.total === 0 ? 0.45 : 1,
                            },
                          ]}
                        />
                      </View>
                      <Text
                        style={[
                          styles.barLabel,
                          {
                            color: bar.isSelected ? palette.blue : palette.mutedLight,
                            fontWeight: bar.isSelected ? '800' : '600',
                          },
                        ]}
                      >
                        {bar.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : (
            <View style={styles.chartWrap}>
              <View style={[styles.chartPlot, { borderBottomColor: palette.borderSoft }]}>
                {monthBuckets.map((b) => {
                  const pct = b.total > 0 ? Math.max(12, Math.round((b.total / maxMonthBar) * 100)) : 4;
                  return (
                    <View key={b.label} style={styles.barCol}>
                      <View style={styles.barTrack}>
                        <View
                          style={[
                            styles.barFill,
                            {
                              height: `${pct}%`,
                              backgroundColor: b.total > 0 ? palette.blue : palette.blueSoft,
                              width: 26,
                            },
                          ]}
                        />
                      </View>
                      <Text style={[styles.barLabel, { color: palette.mutedLight }]}>
                        {b.label}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>
          )}
        </View>

        {/* FULL-WIDTH PREV / NEXT PERIOD BAR BELOW CHART (One-Handed UX + native scoped swipe) */}
        <GestureDetector gesture={financeNavGesture}>
          <View
            style={[
              styles.bottomNavBar,
              cardShadow,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
          <Pressable
            onPress={() => stepPeriod(-1)}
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
            onPress={() => setDayOffset(0)}
            style={styles.bottomNavCenter}
          >
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.1}
              style={[styles.bottomNavTitle, { color: palette.ink }]}
            >
              {period === 'day'
                ? formatDayMonthTR(selectedDate)
                : period === 'week'
                ? `${MONTHS_TR[selectedDate.getMonth()]} · ${weekOfYear}. Hafta`
                : `${MONTHS_TR[selectedDate.getMonth()]} ${selectedDate.getFullYear()}`}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => stepPeriod(1)}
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

        {/* Category Breakdown (shown on Week & Month views) */}
        {period !== 'day' && categoryBreakdown.length > 0 && (
          <View
            style={[
              styles.card,
              cardShadow,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Text style={[styles.cardTitle, { color: palette.ink, marginBottom: 10 }]}>
              Kategori Dağılımı
            </Text>
            <View style={{ gap: 10 }}>
              {categoryBreakdown.map(({ cat, total, pct }) => (
                <View key={cat.id} style={{ gap: 5 }}>
                  <View style={styles.catBreakRow}>
                    <View style={styles.catBreakLeft}>
                      <Ionicons name={cat.icon} size={15} color={palette.blue} />
                      <Text style={[styles.catBreakName, { color: palette.ink }]}>
                        {cat.label}
                      </Text>
                    </View>
                    <Text style={[styles.catBreakAmt, { color: palette.ink }]}>
                      {fmtMoney(total)}{' '}
                      <Text style={{ color: palette.muted, fontFamily: FONTS.bodyMedium }}>%{pct}</Text>
                    </Text>
                  </View>
                  <View style={[styles.catBarTrack, { backgroundColor: palette.surfaceSoft }]}>
                    <View
                      style={[
                        styles.catBarFill,
                        { width: `${pct}%`, backgroundColor: palette.blue },
                      ]}
                    />
                  </View>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* ROUTINE-LIKE DUE RECURRING ITEMS FOR SELECTED DAY (ONLY on exact due dates!) */}
        {period === 'day' && dueRecurringForDay.length > 0 && (
          <View
            style={[
              styles.card,
              cardShadow,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={styles.cardHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardTitle, { color: palette.ink }]}>
                  {dayOffset === 0
                    ? 'Bugünün Planlı İşlemleri'
                    : `${formatDayMonthTR(selectedDate)} Planlı İşlemleri`}
                </Text>
                <Text style={[styles.fixedSub, { color: palette.muted }]}>
                  Onayladıkların gider veya gelirlerine eklenir
                </Text>
              </View>
              <Text style={[styles.cardCount, { color: palette.mutedLight }]}>
                {
                  dueRecurringForDay.filter((r) =>
                    isRecurringPaidForPeriod(r, selectedMonthKey, selectedKey)
                  ).length
                }
                /{dueRecurringForDay.length}
              </Text>
            </View>

            <View style={{ gap: 8, marginTop: 4 }}>
              {dueRecurringForDay.map((rec) => {
                const paid = isRecurringPaidForPeriod(rec, selectedMonthKey, selectedKey);
                const instBadge = getRecurringInstallmentBadge(rec, selectedDate);
                const isInc = isRecurringIncome(rec);
                const parentLabel = rec.parentId ? parentTitleById.get(rec.parentId) : undefined;
                return (
                  <Pressable
                    key={rec.id}
                    onPress={() => handleToggleRecurringPaid(rec.id, selectedMonthKey, selectedKey)}
                    style={[
                      styles.dueRecRow,
                      {
                        backgroundColor: paid
                          ? palette.mode === 'dark'
                            ? 'rgba(52, 211, 153, 0.08)'
                            : 'rgba(5, 150, 105, 0.05)'
                          : palette.surfaceTint,
                        borderColor: paid ? palette.emeraldBorder : palette.border,
                      },
                    ]}
                  >
                    <AnimatedCheckCircle
                      checked={paid}
                      size={24}
                      activeColor={palette.emerald}
                      inactiveBorderColor={isInc ? palette.emerald : palette.blue}
                    />
                    <View style={{ flex: 1 }}>
                      <View style={styles.fixedTitleRow}>
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.fixedTitle,
                            { color: paid ? palette.mutedLight : palette.ink },
                            paid && styles.strikeText,
                          ]}
                        >
                          {rec.title}
                        </Text>
                        {parentLabel && (
                          <View
                            style={[
                              styles.childCountBadge,
                              { backgroundColor: palette.blueSoft },
                            ]}
                          >
                            <Text style={[styles.childCountText, { color: palette.blue }]}>
                              {parentLabel}
                            </Text>
                          </View>
                        )}
                        {isInc && (
                          <View
                            style={[
                              styles.childCountBadge,
                              { backgroundColor: palette.emeraldBg },
                            ]}
                          >
                            <Text style={[styles.childCountText, { color: palette.emerald }]}>
                              Gelir
                            </Text>
                          </View>
                        )}
                        {instBadge && (
                          <View
                            style={[
                              styles.childCountBadge,
                              { backgroundColor: palette.blueSoft },
                            ]}
                          >
                            <Text style={[styles.childCountText, { color: palette.blue }]}>
                              {instBadge}
                            </Text>
                          </View>
                        )}
                      </View>
                      <Text style={[styles.fixedMeta, { color: palette.muted }]}>
                        {getRecurringScheduleLabel(rec)} ·{' '}
                        {paid ? (isInc ? 'Alındı' : 'Ödendi') : 'Bekliyor'}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.fixedAmount,
                        { color: isInc || paid ? palette.emerald : palette.ink },
                      ]}
                    >
                      {isInc ? '+' : ''}
                      {fmtMoney(rec.amount)}
                    </Text>
                    <Pressable
                      onPress={() => openRecurringModal({ editingId: rec.id })}
                      hitSlop={8}
                      style={styles.deleteBtn}
                    >
                      <Ionicons name="create-outline" size={15} color={palette.muted} />
                    </Pressable>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}

        {/* WEEK VIEW: ONLY RECURRING ITEMS DUE IN THIS SELECTED WEEK */}
        {period === 'week' && dueRecurringForWeek.length > 0 && (
          <View
            style={[
              styles.card,
              cardShadow,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={styles.cardHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardTitle, { color: palette.ink }]}>
                  Haftanın Planlı İşlemleri
                </Text>
                <Text style={[styles.fixedSub, { color: palette.muted }]}>
                  Bu hafta vadesi gelen düzenli işlemler
                </Text>
              </View>
              <Text style={[styles.cardCount, { color: palette.mutedLight }]}>
                {
                  dueRecurringForWeek.filter((it) =>
                    isRecurringPaidForPeriod(it.rec, it.monthKey, it.dateKey)
                  ).length
                }
                /{dueRecurringForWeek.length}
              </Text>
            </View>

            <View style={{ gap: 8, marginTop: 4 }}>
              {dueRecurringForWeek.map(({ rec, date, dateKey, monthKey }) => {
                const paid = isRecurringPaidForPeriod(rec, monthKey, dateKey);
                const isInc = isRecurringIncome(rec);
                const parentLabel = rec.parentId ? parentTitleById.get(rec.parentId) : undefined;
                return (
                  <Pressable
                    key={`${rec.id}_${dateKey}`}
                    onPress={() => handleToggleRecurringPaid(rec.id, monthKey, dateKey)}
                    style={[
                      styles.dueRecRow,
                      {
                        backgroundColor: paid
                          ? palette.mode === 'dark'
                            ? 'rgba(52, 211, 153, 0.08)'
                            : 'rgba(5, 150, 105, 0.05)'
                          : palette.surfaceTint,
                        borderColor: paid ? palette.emeraldBorder : palette.border,
                      },
                    ]}
                  >
                    <AnimatedCheckCircle
                      checked={paid}
                      size={23}
                      activeColor={palette.emerald}
                      inactiveBorderColor={isInc ? palette.emerald : palette.blue}
                    />
                    <View style={{ flex: 1 }}>
                      <View style={styles.fixedTitleRow}>
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.fixedTitle,
                            { color: paid ? palette.mutedLight : palette.ink },
                            paid && styles.strikeText,
                          ]}
                        >
                          {rec.title}
                        </Text>
                        {parentLabel && (
                          <View
                            style={[
                              styles.childCountBadge,
                              { backgroundColor: palette.blueSoft },
                            ]}
                          >
                            <Text style={[styles.childCountText, { color: palette.blue }]}>
                              {parentLabel}
                            </Text>
                          </View>
                        )}
                      </View>
                      <Text style={[styles.fixedMeta, { color: palette.muted }]}>
                        {formatDayMonthTR(date)} ·{' '}
                        {paid ? (isInc ? 'Alındı' : 'Ödendi') : 'Bekliyor'}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.fixedAmount,
                        { color: isInc || paid ? palette.emerald : palette.ink },
                      ]}
                    >
                      {isInc ? '+' : ''}
                      {fmtMoney(rec.amount)}
                    </Text>
                    <Pressable
                      onPress={() => openRecurringModal({ editingId: rec.id })}
                      hitSlop={8}
                      style={styles.deleteBtn}
                    >
                      <Ionicons name="create-outline" size={15} color={palette.muted} />
                    </Pressable>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}

        {/* SCOPED EXPENSES (In Day view: ONLY that day's expenses!) */}
        <View
          style={[
            styles.card,
            cardShadow,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={styles.cardHeader}>
            <Text style={[styles.cardTitle, { color: palette.ink }]}>
              {period === 'day'
                ? dayOffset === 0
                  ? 'Bugünün Harcamaları'
                  : `${formatDayMonthTR(selectedDate)} Harcamaları`
                : period === 'week'
                ? 'Haftanın Harcamaları'
                : 'Ayın Harcamaları'}
            </Text>
            <View style={styles.cardHeaderRight}>
              <Text style={[styles.cardCount, { color: palette.mutedLight }]}>
                {filteredScopedExpenses.length} kayıt
              </Text>
              {isMonthExpandable && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    monthExpensesExpanded
                      ? 'Ayın harcamalarını daralt'
                      : 'Ayın tüm harcamalarını göster'
                  }
                  onPress={() => setMonthExpensesExpanded((v) => !v)}
                  hitSlop={8}
                  style={({ pressed }) => [
                    styles.expandArrowBtn,
                    { backgroundColor: palette.blueSoft, borderColor: palette.border },
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons
                    name={monthExpensesExpanded ? 'chevron-up' : 'chevron-down'}
                    size={14}
                    color={palette.blue}
                  />
                </Pressable>
              )}
            </View>
          </View>

          {/* Month View: Search & One-Tap Category Filter */}
          {period === 'month' && scopedExpenses.length > 0 && (
            <View style={styles.monthFilterBlock}>
              <View
                style={[
                  styles.searchBox,
                  {
                    backgroundColor: palette.surfaceTint,
                    borderColor: palette.border,
                  },
                ]}
              >
                <Ionicons name="search" size={15} color={palette.mutedLight} />
                <TextInput
                  value={expenseSearch}
                  onChangeText={setExpenseSearch}
                  placeholder="Harcama veya kategori ara..."
                  placeholderTextColor={palette.mutedLight}
                  style={[styles.searchInput, { color: palette.ink }]}
                />
                {expenseSearch.length > 0 && (
                  <Pressable onPress={() => setExpenseSearch('')} hitSlop={8}>
                    <Ionicons name="close-circle" size={16} color={palette.mutedLight} />
                  </Pressable>
                )}
              </View>

              <ScrollView
                horizontal
                nestedScrollEnabled
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filterChipsRow}
              >
                <Pressable
                  onPress={() => setSelectedCategoryFilter('all')}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor:
                        effectiveCategoryFilter === 'all' ? palette.blue : palette.surfaceSoft,
                      borderColor:
                        effectiveCategoryFilter === 'all' ? palette.blue : palette.borderSoft,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      {
                        color:
                          effectiveCategoryFilter === 'all' ? '#FFFFFF' : palette.inkSecondary,
                      },
                    ]}
                  >
                    Tümü
                  </Text>
                </Pressable>
                {expenseCategories.map((cat) => {
                  const active = effectiveCategoryFilter === cat.id;
                  return (
                    <Pressable
                      key={cat.id}
                      onPress={() => setSelectedCategoryFilter(active ? 'all' : cat.id)}
                      style={[
                        styles.filterChip,
                        {
                          backgroundColor: active ? palette.blue : palette.surfaceSoft,
                          borderColor: active ? palette.blue : palette.borderSoft,
                        },
                      ]}
                    >
                      <Ionicons
                        name={cat.icon}
                        size={12}
                        color={active ? '#FFFFFF' : palette.blue}
                      />
                      <Text
                        style={[
                          styles.filterChipText,
                          { color: active ? '#FFFFFF' : palette.inkSecondary },
                        ]}
                      >
                        {cat.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          )}

          {filteredScopedExpenses.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="receipt-outline" size={24} color={palette.mutedLight} />
              <Text style={[styles.emptyText, { color: palette.muted }]}>
                {period === 'day'
                  ? 'Bu güne ait harcama kaydı yok.'
                  : 'Bu dönem için harcama bulunmuyor.'}
              </Text>
            </View>
          ) : (
            <View>
              {displayedExpenses.map((ex, index) => {
                const cat = getCategoryById(ex.category, expenseCategories);
                const dateObj = parseDateKey(ex.date);
                const isRecAuto = isRecurringExpenseEntry(ex.id);
                return (
                  <SoftEnterView
                    key={ex.id}
                    animate={ex.id === lastAddedId}
                    layoutAnimated
                    style={[
                      styles.expenseRow,
                      index > 0 && {
                        borderTopWidth: 1,
                        borderTopColor: palette.borderSoft,
                      },
                    ]}
                  >
                    <View style={[styles.catIconBox, { backgroundColor: palette.blueSoft }]}>
                      <Ionicons name={cat.icon} size={19} color={palette.blue} />
                    </View>
                    <Pressable
                      onLongPress={() => {
                        if (isRecAuto) return;
                        if (Platform.OS !== 'web') {
                          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
                        }
                        openExpenseModal(ex.id);
                      }}
                      delayLongPress={280}
                      style={styles.expenseMid}
                    >
                      <View style={styles.fixedTitleRow}>
                        <Text
                          numberOfLines={1}
                          style={[styles.expenseTitle, { color: palette.ink, flexShrink: 1 }]}
                        >
                          {ex.title}
                        </Text>
                        {isRecAuto && (
                          <View
                            style={[
                              styles.childCountBadge,
                              { backgroundColor: palette.emeraldBg },
                            ]}
                          >
                            <Text style={[styles.childCountText, { color: palette.emerald }]}>
                              Düzenli
                            </Text>
                          </View>
                        )}
                      </View>
                      <Text style={[styles.expenseMeta, { color: palette.mutedLight }]}>
                        {cat.label}
                        {period !== 'day' ? ` · ${formatDayMonthTR(dateObj)}` : ''}
                      </Text>
                    </Pressable>
                    <View style={styles.expenseRight}>
                      <Text style={[styles.expenseAmount, { color: palette.rose }]}>
                        -{fmtMoney(ex.amount)}
                      </Text>
                      {!isRecAuto && (
                        <Pressable
                          accessibilityLabel="Harcamayı düzenle"
                          onPress={() => openExpenseModal(ex.id)}
                          hitSlop={8}
                          style={styles.deleteBtn}
                        >
                          <Ionicons name="create-outline" size={14} color={palette.muted} />
                        </Pressable>
                      )}
                      <Pressable
                        onPress={() => handleDeleteExpense(ex.id)}
                        hitSlop={8}
                        style={styles.deleteBtn}
                      >
                        <Ionicons name="close" size={14} color={palette.mutedLight} />
                      </Pressable>
                    </View>
                  </SoftEnterView>
                );
              })}

              {sixthFadeExpense && (() => {
                const cat = getCategoryById(sixthFadeExpense.category, expenseCategories);
                const dateObj = parseDateKey(sixthFadeExpense.date);
                return (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Ayın tüm harcamalarını genişlet"
                    onPress={() => setMonthExpensesExpanded(true)}
                    style={[
                      styles.fadeRowWrap,
                      { borderTopWidth: 1, borderTopColor: palette.borderSoft },
                    ]}
                  >
                    <View pointerEvents="none" style={[styles.expenseRow, { opacity: 0.62 }]}>
                      <View style={[styles.catIconBox, { backgroundColor: palette.blueSoft }]}>
                        <Ionicons name={cat.icon} size={19} color={palette.blue} />
                      </View>
                      <View style={styles.expenseMid}>
                        <Text
                          numberOfLines={1}
                          style={[styles.expenseTitle, { color: palette.ink }]}
                        >
                          {sixthFadeExpense.title}
                        </Text>
                        <Text style={[styles.expenseMeta, { color: palette.mutedLight }]}>
                          {cat.label} · {formatDayMonthTR(dateObj)}
                        </Text>
                      </View>
                      <View style={styles.expenseRight}>
                        <Text style={[styles.expenseAmount, { color: palette.rose }]}>
                          -{fmtMoney(sixthFadeExpense.amount)}
                        </Text>
                      </View>
                    </View>

                    <LinearGradient
                      pointerEvents="none"
                      colors={fadeOverlayColors}
                      locations={[0, 0.58, 1]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 0, y: 1 }}
                      style={StyleSheet.absoluteFill}
                    />

                    <View
                      pointerEvents="none"
                      style={[
                        styles.bottomExpandArrow,
                        { backgroundColor: palette.blueSoft, borderColor: palette.border },
                      ]}
                    >
                      <Ionicons name="chevron-down" size={15} color={palette.blue} />
                    </View>
                  </Pressable>
                );
              })()}
            </View>
          )}
        </View>

        {/* SCOPED INCOMES (Only rendered when there is income in the selected Day/Week/Month — inline editable!) */}
        {scopedIncomes.length > 0 && (
          <View
            style={[
              styles.card,
              cardShadow,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={styles.cardHeader}>
              <Text style={[styles.cardTitle, { color: palette.ink }]}>
                {period === 'day'
                  ? dayOffset === 0
                    ? 'Bugünün Gelirleri'
                    : `${formatDayMonthTR(selectedDate)} Gelirleri`
                  : period === 'week'
                  ? 'Haftanın Gelirleri'
                  : 'Ayın Gelirleri'}
              </Text>
              <View style={styles.cardHeaderRight}>
                <Text style={[styles.cardCount, { color: palette.emerald }]}>
                  +{fmtMoney(scopedIncomesTotal)}
                </Text>
                {isMonthIncomesExpandable && (
                  <Pressable
                    onPress={() => setMonthIncomesExpanded((v) => !v)}
                    hitSlop={8}
                    style={({ pressed }) => [
                      styles.expandHeaderBtn,
                      { backgroundColor: palette.emeraldBg },
                      pressed && styles.pressed,
                    ]}
                  >
                    <Ionicons
                      name={monthIncomesExpanded ? 'chevron-up' : 'chevron-down'}
                      size={15}
                      color={palette.emerald}
                    />
                  </Pressable>
                )}
              </View>
            </View>

            <View>
              {displayedScopedIncomes.map((inc, idx) => {
                const dateObj = parseDateKey(inc.date);
                const isEditingThis = inlineEditIncomeId === inc.id;
                return (
                  <SoftEnterView
                    key={inc.id}
                    animate={inc.id === lastAddedId}
                    layoutAnimated
                    style={[
                      idx > 0 && { borderTopWidth: 1, borderTopColor: palette.borderSoft },
                    ]}
                  >
                    {isEditingThis ? (
                      <View style={{ paddingVertical: 10, gap: 8 }}>
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          <TextInput
                            value={inlineEditIncomeTitle}
                            onChangeText={setInlineEditIncomeTitle}
                            placeholder="Kaynak"
                            placeholderTextColor={palette.mutedLight}
                            style={[
                              styles.catBudgetInput,
                              {
                                flex: 1,
                                width: undefined,
                                textAlign: 'left',
                                backgroundColor: palette.surfaceTint,
                                borderColor: palette.border,
                                color: palette.ink,
                              },
                            ]}
                          />
                          <TextInput
                            value={inlineEditIncomeAmount}
                            onChangeText={(t) =>
                              setInlineEditIncomeAmount(sanitizeMoneyInput(t))
                            }
                            keyboardType="decimal-pad"
                            placeholder="Tutar"
                            placeholderTextColor={palette.mutedLight}
                            style={[
                              styles.catBudgetInput,
                              {
                                width: 96,
                                backgroundColor: palette.surfaceTint,
                                borderColor: palette.border,
                                color: palette.emerald,
                              },
                            ]}
                          />
                        </View>
                        <View
                          style={{
                            flexDirection: 'row',
                            justifyContent: 'flex-end',
                            gap: 7,
                          }}
                        >
                          <Pressable
                            onPress={() => setInlineEditIncomeId(null)}
                            style={[
                              styles.incomeHistMiniBtn,
                              { backgroundColor: palette.surfaceSoft },
                            ]}
                          >
                            <Text style={[styles.incomeHistMiniText, { color: palette.muted }]}>
                              Vazgeç
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={() => {
                              const parsed = parseMoneyInput(inlineEditIncomeAmount);
                              if (inlineEditIncomeTitle.trim() && parsed > 0) {
                                updateIncome({
                                  id: inc.id,
                                  title: inlineEditIncomeTitle.trim(),
                                  amount: parsed,
                                });
                                setInlineEditIncomeId(null);
                              }
                            }}
                            style={[
                              styles.incomeHistMiniBtn,
                              { backgroundColor: palette.emerald },
                            ]}
                          >
                            <Text style={[styles.incomeHistMiniText, { color: '#FFFFFF' }]}>
                              Kaydet
                            </Text>
                          </Pressable>
                        </View>
                      </View>
                    ) : (
                      <View style={styles.expenseRow}>
                        <Pressable
                          onPress={() => {
                            setInlineEditIncomeId(inc.id);
                            setInlineEditIncomeTitle(inc.title);
                            setInlineEditIncomeAmount(formatMoneyEditable(inc.amount));
                          }}
                          style={({ pressed }) => [
                            styles.expenseMainPress,
                            pressed && styles.pressed,
                          ]}
                        >
                          <View
                            style={[
                              styles.catIconBox,
                              { backgroundColor: palette.emeraldBg },
                            ]}
                          >
                            <Ionicons
                              name="arrow-down-circle-outline"
                              size={19}
                              color={palette.emerald}
                            />
                          </View>
                          <View style={styles.expenseMid}>
                            <Text
                              numberOfLines={1}
                              style={[styles.expenseTitle, { color: palette.ink }]}
                            >
                              {inc.title}
                            </Text>
                            <Text style={[styles.expenseMeta, { color: palette.mutedLight }]}>
                              Gelir · {formatDayMonthTR(dateObj)}
                            </Text>
                          </View>
                          <View style={styles.expenseRight}>
                            <Text
                              style={[styles.expenseAmount, { color: palette.emerald }]}
                            >
                              +{fmtMoney(inc.amount)}
                            </Text>
                          </View>
                        </Pressable>
                        <Pressable
                          onPress={() => {
                            setInlineEditIncomeId(inc.id);
                            setInlineEditIncomeTitle(inc.title);
                            setInlineEditIncomeAmount(formatMoneyEditable(inc.amount));
                          }}
                          hitSlop={8}
                          style={styles.deleteBtn}
                        >
                          <Ionicons name="create-outline" size={14} color={palette.muted} />
                        </Pressable>
                        <Pressable
                          onPress={() => deleteIncome(inc.id)}
                          hitSlop={8}
                          style={styles.deleteBtn}
                        >
                          <Ionicons name="close" size={14} color={palette.mutedLight} />
                        </Pressable>
                      </View>
                    )}
                  </SoftEnterView>
                );
              })}
            </View>
          </View>
        )}

        {/* DAY / WEEK VIEW: compact shortcut instead of showing non-due monthly payments every day */}
        {period !== 'month' && activeRecurringLeafCount > 0 && (
          <Pressable
            onPress={() => setPeriod('month')}
            style={({ pressed }) => [
              styles.manageRecurringShortcut,
              cardShadow,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
              },
              pressed && styles.pressed,
            ]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9, flex: 1 }}>
              <View style={[styles.fixedIconBox, { backgroundColor: palette.blueSoft }]}>
                <Ionicons name="repeat-outline" size={16} color={palette.blue} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.fixedTitle, { color: palette.ink }]}>
                  Düzenli İşlemler ({activeRecurringLeafCount})
                </Text>
                <Text style={[styles.fixedMeta, { color: palette.muted }]}>
                  Yalnızca vadesi gelen günlerde görünür · Tümünü yönet
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={16} color={palette.muted} />
          </Pressable>
        )}

        {/* SABİT ÖDEMELER (PARENT-CHILD TREE LIST — shown in Month view so Day/Week never show non-due items!) */}
        {period === 'month' && (
        <View
          style={[
            styles.card,
            cardShadow,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={styles.cardHeader}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.cardTitle, { color: palette.ink }]}>
                Düzenli İşlemler{activeRecurringLeafCount > 0 ? ` (${activeRecurringLeafCount})` : ''}
              </Text>
              <Text style={[styles.fixedSub, { color: palette.muted }]}>
                Aylık gider {fmtMoney(totalRecurringMonthly)}
                {totalRecurringIncomeMonthly > 0
                  ? ` · Gelir +${fmtMoney(totalRecurringIncomeMonthly)}`
                  : ''}
              </Text>
            </View>
            <Pressable onPress={() => openRecurringModal()}>
              <Text style={[styles.linkAction, { color: palette.blue }]}>+ Ekle</Text>
            </Pressable>
          </View>

          {recurringTree.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="repeat-outline" size={22} color={palette.mutedLight} />
              <Text style={[styles.emptyText, { color: palette.muted }]}>
                Henüz sabit ödeme eklenmedi.
              </Text>
            </View>
          ) : (
            <View style={{ gap: 8, marginTop: 4 }}>
              {recurringTree.map(({ parent, children, groupTotal }) => {
                const cat = getCategoryById(parent.category, expenseCategories);
                const hasChildren = children.length > 0;
                const isExpanded = Boolean(expandedParentIds[parent.id]);
                const parentDateKey = getWeeklyOccurrenceDateKey(parent, selectedDate);
                const parentPaid = isRecurringPaidForPeriod(
                  parent,
                  selectedMonthKey,
                  parentDateKey
                );
                const parentInstBadge = !hasChildren
                  ? getRecurringInstallmentBadge(parent, selectedDate)
                  : null;
                const parentIsIncome = isRecurringIncome(parent);

                return (
                  <SoftEnterView
                    key={parent.id}
                    animate={
                      parent.id === lastAddedId ||
                      children.some((c) => c.id === lastAddedId)
                    }
                    layoutAnimated
                    style={[
                      styles.fixedGroupBox,
                      {
                        backgroundColor: palette.surfaceTint,
                        borderColor:
                          !hasChildren && parentPaid
                            ? palette.emeraldBorder
                            : palette.border,
                      },
                    ]}
                  >
                    <Pressable
                      onPress={() =>
                        hasChildren
                          ? toggleExpandParent(parent.id)
                          : handleToggleRecurringPaid(parent.id, selectedMonthKey, parentDateKey)
                      }
                      style={styles.fixedParentRow}
                    >
                      {hasChildren ? (
                        <View style={[styles.fixedIconBox, { backgroundColor: palette.blueSoft }]}>
                          <Ionicons name={cat.icon} size={17} color={palette.blue} />
                        </View>
                      ) : (
                        <AnimatedCheckCircle
                          checked={parentPaid}
                          size={23}
                          activeColor={palette.emerald}
                          inactiveBorderColor={palette.blue}
                        />
                      )}

                      <View style={{ flex: 1 }}>
                        <View style={styles.fixedTitleRow}>
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.fixedTitle,
                              { color: !hasChildren && parentPaid ? palette.mutedLight : palette.ink },
                              !hasChildren && parentPaid && styles.strikeText,
                            ]}
                          >
                            {parent.title}
                          </Text>
                          {hasChildren ? (
                            <View
                              style={[
                                styles.childCountBadge,
                                { backgroundColor: palette.blueSoft },
                              ]}
                            >
                              <Text style={[styles.childCountText, { color: palette.blue }]}>
                                {children.length} alt
                              </Text>
                            </View>
                          ) : parentIsIncome ? (
                            <View
                              style={[
                                styles.childCountBadge,
                                { backgroundColor: palette.emeraldBg },
                              ]}
                            >
                              <Text style={[styles.childCountText, { color: palette.emerald }]}>
                                Gelir
                              </Text>
                            </View>
                          ) : null}
                          {!hasChildren && parentInstBadge ? (
                            <View
                              style={[
                                styles.childCountBadge,
                                { backgroundColor: palette.blueSoft },
                              ]}
                            >
                              <Text style={[styles.childCountText, { color: palette.blue }]}>
                                {parentInstBadge}
                              </Text>
                            </View>
                          ) : null}
                        </View>
                        <Text style={[styles.fixedMeta, { color: palette.muted }]}>
                          {hasChildren
                            ? parent.amount > 0
                              ? `Ana ${fmtMoney(parent.amount)} + ${children.length} alt üyelik`
                              : `${children.length} alt abonelik`
                            : `${getRecurringScheduleLabel(parent)}${
                                parentPaid ? (parentIsIncome ? ' · Alındı' : ' · Ödendi') : ''
                              }`}
                        </Text>
                      </View>

                      <View style={styles.fixedRight}>
                        <Text
                          style={[
                            styles.fixedAmount,
                            {
                              color:
                                parentIsIncome || (!hasChildren && parentPaid)
                                  ? palette.emerald
                                  : palette.ink,
                            },
                          ]}
                        >
                          {parentIsIncome ? '+' : ''}
                          {fmtMoney(groupTotal)}
                        </Text>
                        <Pressable
                          onPress={() => openRecurringModal({ editingId: parent.id })}
                          hitSlop={8}
                          style={styles.deleteBtn}
                        >
                          <Ionicons name="create-outline" size={15} color={palette.muted} />
                        </Pressable>
                        {hasChildren ? (
                          <Ionicons
                            name={isExpanded ? 'chevron-up' : 'chevron-down'}
                            size={16}
                            color={palette.muted}
                          />
                        ) : (
                          <Pressable
                            onPress={() => deleteRecurringPayment(parent.id)}
                            hitSlop={8}
                            style={styles.deleteBtn}
                          >
                            <Ionicons name="close" size={14} color={palette.mutedLight} />
                          </Pressable>
                        )}
                      </View>
                    </Pressable>

                    {/* Indented Child Sub-Subscriptions Branch (smooth Reanimated reveal) */}
                    {hasChildren && isExpanded && (
                      <Reanimated.View
                        entering={FINANCE_ENTER}
                        layout={FINANCE_LAYOUT}
                        style={[
                          styles.childrenTree,
                          { borderTopColor: palette.borderSoft },
                        ]}
                      >
                        {parent.amount > 0 && (
                          <Pressable
                            onPress={() =>
                              handleToggleRecurringPaid(parent.id, selectedMonthKey, parentDateKey)
                            }
                            style={styles.childRow}
                          >
                            <View
                              style={[
                                styles.branchLine,
                                { backgroundColor: palette.border },
                              ]}
                            />
                            <AnimatedCheckCircle
                              checked={parentPaid}
                              size={20}
                              activeColor={palette.emerald}
                              inactiveBorderColor={palette.blue}
                            />
                            <View style={{ flex: 1 }}>
                              <Text
                                numberOfLines={1}
                                style={[
                                  styles.childTitle,
                                  { color: palette.inkSecondary },
                                  parentPaid && styles.strikeText,
                                ]}
                              >
                                {parent.title} (Ana Üyelik)
                              </Text>
                              <Text style={[styles.childMeta, { color: palette.mutedLight }]}>
                                {getRecurringScheduleLabel(parent)}
                                {parentPaid ? ' · Ödendi' : ''}
                              </Text>
                            </View>
                            <Text
                              style={[
                                styles.childAmount,
                                { color: parentPaid ? palette.emerald : palette.ink },
                              ]}
                            >
                              {fmtMoney(parent.amount)}
                            </Text>
                          </Pressable>
                        )}

                        {children.map((child) => {
                          const childDateKey = getWeeklyOccurrenceDateKey(child, selectedDate);
                          const childPaid = isRecurringPaidForPeriod(
                            child,
                            selectedMonthKey,
                            childDateKey
                          );
                          return (
                            <Pressable
                              key={child.id}
                              onPress={() =>
                                handleToggleRecurringPaid(child.id, selectedMonthKey, childDateKey)
                              }
                              style={styles.childRow}
                            >
                              <View
                                style={[
                                  styles.branchLine,
                                  { backgroundColor: palette.border },
                                ]}
                              />
                              <AnimatedCheckCircle
                                checked={childPaid}
                                size={20}
                                activeColor={palette.emerald}
                                inactiveBorderColor={palette.blue}
                              />
                              <View style={{ flex: 1 }}>
                                <Text
                                  numberOfLines={1}
                                  style={[
                                    styles.childTitle,
                                    { color: palette.inkSecondary },
                                    childPaid && styles.strikeText,
                                  ]}
                                >
                                  {child.title}
                                </Text>
                                <Text style={[styles.childMeta, { color: palette.mutedLight }]}>
                                  {getRecurringScheduleLabel(child)}
                                  {childPaid ? ' · Ödendi' : ''}
                                </Text>
                              </View>
                              <View style={styles.childRight}>
                                <Text
                                  style={[
                                    styles.childAmount,
                                    { color: childPaid ? palette.emerald : palette.ink },
                                  ]}
                                >
                                  {fmtMoney(child.amount)}
                                </Text>
                                <Pressable
                                  onPress={() => openRecurringModal({ editingId: child.id })}
                                  hitSlop={8}
                                  style={styles.deleteBtn}
                                >
                                  <Ionicons name="create-outline" size={14} color={palette.muted} />
                                </Pressable>
                                <Pressable
                                  onPress={() => deleteRecurringPayment(child.id)}
                                  hitSlop={8}
                                  style={styles.deleteBtn}
                                >
                                  <Ionicons name="close" size={13} color={palette.mutedLight} />
                                </Pressable>
                              </View>
                            </Pressable>
                          );
                        })}

                        <Pressable
                          onPress={() => openRecurringModal({ parentTitle: parent.title })}
                          style={({ pressed }) => [
                            styles.addChildBtn,
                            { borderColor: palette.borderSoft },
                            pressed && styles.pressed,
                          ]}
                        >
                          <Ionicons name="add" size={14} color={palette.blue} />
                          <Text style={[styles.addChildText, { color: palette.blue }]}>
                            Alt Ödeme Ekle
                          </Text>
                        </Pressable>
                      </Reanimated.View>
                    )}
                  </SoftEnterView>
                );
              })}
            </View>
          )}
        </View>
        )}

        {/* BIRIKIM KUMBARASI (LIQUID-FILLING SAVINGS GOALS) */}
        <SavingsGoalsCard
          goals={state.savingsGoals ?? []}
          currencySymbol={currencySymbol}
          lastAddedId={lastAddedId}
          palette={palette}
          cardShadow={cardShadow}
          fmtMoney={fmtMoney}
          onAdd={addSavingsGoal}
          onDeposit={depositSavingsGoal}
          onUpdate={updateSavingsGoal}
          onDelete={deleteSavingsGoal}
        />
      </ScrollView>

        {/* Income History & Inline Edit/Delete Modal */}
        <SoftSheetModal
          visible={incomeHistoryOpen}
          onClose={() => {
            setEditingIncomeId(null);
            setIncomeHistoryOpen(false);
          }}
        >
          <View style={styles.budgetModalHeader}>
            <Text style={[styles.cardTitle, { color: palette.ink }]}>
              Gelir Geçmişi ({displayedIncomes.length})
            </Text>
            <Pressable
              onPress={() => {
                setEditingIncomeId(null);
                setIncomeHistoryOpen(false);
              }}
              style={[styles.budgetCloseBtn, { backgroundColor: palette.surfaceSoft }]}
            >
              <Ionicons name="close" size={18} color={palette.muted} />
            </Pressable>
          </View>
          <View style={styles.incomeScopeRow}>
            <Pressable
              onPress={() => setIncomeHistoryScope('month')}
              style={[
                styles.incomeScopePill,
                {
                  backgroundColor:
                    incomeHistoryScope === 'month' ? palette.blue : palette.surfaceSoft,
                  borderColor:
                    incomeHistoryScope === 'month' ? palette.blue : palette.borderSoft,
                },
              ]}
            >
              <Text
                style={[
                  styles.incomeScopeText,
                  {
                    color:
                      incomeHistoryScope === 'month' ? '#FFFFFF' : palette.inkSecondary,
                  },
                ]}
              >
                {selectedMonthLabel}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setIncomeHistoryScope('all')}
              style={[
                styles.incomeScopePill,
                {
                  backgroundColor:
                    incomeHistoryScope === 'all' ? palette.blue : palette.surfaceSoft,
                  borderColor:
                    incomeHistoryScope === 'all' ? palette.blue : palette.borderSoft,
                },
              ]}
            >
              <Text
                style={[
                  styles.incomeScopeText,
                  {
                    color:
                      incomeHistoryScope === 'all' ? '#FFFFFF' : palette.inkSecondary,
                  },
                ]}
              >
                Tümü ({state.incomes.length})
              </Text>
            </Pressable>
            <Text style={[styles.incomeScopeTotal, { color: palette.emerald }]}>
              {fmtMoney(displayedIncomesTotal)}
            </Text>
          </View>

          {displayedIncomes.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="cash-outline" size={24} color={palette.mutedLight} />
              <Text style={[styles.emptyText, { color: palette.muted }]}>
                Bu dönem için gelir kaydı bulunmuyor.
              </Text>
            </View>
          ) : (
            <View style={{ gap: 8 }}>
              {displayedIncomes.map((inc) => {
                const isEditing = editingIncomeId === inc.id;
                const incDate = parseDateKey(inc.date);
                return (
                  <View
                    key={inc.id}
                    style={[
                      styles.incomeHistRow,
                      {
                        backgroundColor: palette.surfaceTint,
                        borderColor: isEditing ? palette.blue : palette.borderSoft,
                      },
                    ]}
                  >
                    {isEditing ? (
                      <View style={{ flex: 1, gap: 7 }}>
                        <View style={{ flexDirection: 'row', gap: 7 }}>
                          <TextInput
                            value={editIncomeTitle}
                            onChangeText={setEditIncomeTitle}
                            placeholder="Kaynak"
                            placeholderTextColor={palette.mutedLight}
                            style={[
                              styles.catBudgetInput,
                              {
                                flex: 1,
                                width: undefined,
                                textAlign: 'left',
                                backgroundColor: palette.surface,
                                borderColor: palette.border,
                                color: palette.ink,
                              },
                            ]}
                          />
                          <TextInput
                            value={editIncomeAmount}
                            onChangeText={(t) => setEditIncomeAmount(sanitizeMoneyInput(t))}
                            keyboardType="decimal-pad"
                            placeholder="Tutar"
                            placeholderTextColor={palette.mutedLight}
                            style={[
                              styles.catBudgetInput,
                              {
                                width: 88,
                                backgroundColor: palette.surface,
                                borderColor: palette.border,
                                color: palette.emerald,
                              },
                            ]}
                          />
                        </View>
                        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 7 }}>
                          <Pressable
                            onPress={() => setEditingIncomeId(null)}
                            style={[
                              styles.incomeHistMiniBtn,
                              { backgroundColor: palette.surfaceSoft },
                            ]}
                          >
                            <Text style={[styles.incomeHistMiniText, { color: palette.muted }]}>
                              Vazgeç
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={() => {
                              const parsed = parseMoneyInput(editIncomeAmount);
                              if (editIncomeTitle.trim() && parsed > 0) {
                                updateIncome({
                                  id: inc.id,
                                  title: editIncomeTitle.trim(),
                                  amount: parsed,
                                });
                                setEditingIncomeId(null);
                              }
                            }}
                            style={[
                              styles.incomeHistMiniBtn,
                              { backgroundColor: palette.emerald },
                            ]}
                          >
                            <Text style={[styles.incomeHistMiniText, { color: '#FFFFFF' }]}>
                              Kaydet
                            </Text>
                          </Pressable>
                        </View>
                      </View>
                    ) : (
                      <>
                        <View style={{ flex: 1 }}>
                          <Text
                            numberOfLines={1}
                            style={[styles.fixedTitle, { color: palette.ink }]}
                          >
                            {inc.title}
                          </Text>
                          <Text style={[styles.fixedMeta, { color: palette.muted }]}>
                            {formatDayMonthTR(incDate)} {incDate.getFullYear()}
                          </Text>
                        </View>
                        <Text style={[styles.fixedAmount, { color: palette.emerald }]}>
                          +{fmtMoney(inc.amount)}
                        </Text>
                        <Pressable
                          onPress={() => {
                            setEditingIncomeId(inc.id);
                            setEditIncomeTitle(inc.title);
                            setEditIncomeAmount(formatMoneyEditable(inc.amount));
                          }}
                          hitSlop={8}
                          style={styles.deleteBtn}
                        >
                          <Ionicons name="create-outline" size={15} color={palette.muted} />
                        </Pressable>
                        <Pressable
                          onPress={() => deleteIncome(inc.id)}
                          hitSlop={8}
                          style={styles.deleteBtn}
                        >
                          <Ionicons name="close" size={15} color={palette.mutedLight} />
                        </Pressable>
                      </>
                    )}
                  </View>
                );
              })}
            </View>
          )}
        </SoftSheetModal>

      {/* Monthly & Category Budget Limits Modal */}
      <SoftSheetModal
        visible={budgetModalOpen}
        onClose={() => setBudgetModalOpen(false)}
      >
        <View style={styles.budgetModalHeader}>
          <Text style={[styles.cardTitle, { color: palette.ink }]}>Bütçe Limitleri</Text>
          <Pressable
            onPress={() => setBudgetModalOpen(false)}
            style={[styles.budgetCloseBtn, { backgroundColor: palette.surfaceSoft }]}
          >
            <Ionicons name="close" size={18} color={palette.muted} />
          </Pressable>
        </View>
        <Text style={[styles.budgetModalSub, { color: palette.muted }]}>
          Limitin %80&apos;ine ulaştığında yumuşak uyarı alırsın. Boş bırakılan limit kaldırılır.
        </Text>

        <Text style={[styles.budgetLabel, { color: palette.inkSecondary }]}>
          Aylık Toplam Limit ({currencySymbol})
        </Text>
        <TextInput
          value={monthlyBudgetInput}
          onChangeText={(txt) => setMonthlyBudgetInput(sanitizeMoneyInput(txt))}
          keyboardType="decimal-pad"
          placeholder="Örn: 20000"
          placeholderTextColor={palette.mutedLight}
          style={[
            styles.budgetInput,
            {
              backgroundColor: palette.surfaceTint,
              borderColor: palette.border,
              color: palette.blue,
            },
          ]}
        />

        <Text style={[styles.budgetLabel, { color: palette.inkSecondary }]}>
          Kategori Limitleri ({currencySymbol})
        </Text>
        <View style={styles.catBudgetList}>
          {expenseCategories.map((cat) => (
            <View
              key={cat.id}
              style={[
                styles.catBudgetRow,
                {
                  backgroundColor: palette.surfaceTint,
                  borderColor: palette.borderSoft,
                },
              ]}
            >
              <View style={styles.catBreakLeft}>
                <Ionicons name={cat.icon} size={15} color={palette.blue} />
                <Text style={[styles.catBudgetName, { color: palette.ink }]}>
                  {cat.label}
                </Text>
              </View>
              <TextInput
                value={catBudgetInputs[cat.id] ?? ''}
                onChangeText={(txt) =>
                  setCatBudgetInputs((prev) => ({
                    ...prev,
                    [cat.id]: sanitizeMoneyInput(txt),
                  }))
                }
                keyboardType="decimal-pad"
                placeholder="Limitsiz"
                placeholderTextColor={palette.mutedLight}
                style={[
                  styles.catBudgetInput,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.border,
                    color: palette.ink,
                  },
                ]}
              />
            </View>
          ))}
        </View>

        <Pressable
          onPress={handleSaveBudgets}
          style={({ pressed }) => [
            styles.budgetSaveBtn,
            { backgroundColor: palette.blue },
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.budgetSaveText}>Limitleri Kaydet</Text>
        </Pressable>
      </SoftSheetModal>
    </LinearGradient>
  );
});

export default function FinanceScreen() {
  const store = useFocusedStore(1);
  return <FinanceScreenContent store={store} />;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 16,
    gap: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  budgetBanner: {
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 8,
  },
  budgetBannerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  budgetBannerTitle: {
    fontSize: 12.5,
    fontFamily: FONTS.bodyBold,
  },
  budgetBannerPct: {
    fontSize: 12,
    fontFamily: FONTS.bodyBold,
    fontVariant: ['tabular-nums'],
  },
  catAlertsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  catAlertChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  catAlertText: {
    fontSize: 11,
    fontFamily: FONTS.bodyBold,
    fontVariant: ['tabular-nums'],
  },
  monthFilterBlock: {
    gap: 8,
    marginBottom: 10,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 13,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    fontFamily: FONTS.bodyMedium,
    paddingVertical: 0,
  },
  filterChipsRow: {
    gap: 6,
    paddingVertical: 2,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  filterChipText: {
    fontSize: 11.5,
    fontFamily: FONTS.bodySemiBold,
    includeFontPadding: false,
  },
  budgetModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  budgetCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  budgetModalSub: {
    fontSize: 12,
    fontFamily: FONTS.bodyRegular,
    lineHeight: 17,
    marginBottom: 12,
  },
  budgetLabel: {
    fontSize: 12,
    fontFamily: FONTS.bodySemiBold,
    marginBottom: 6,
  },
  budgetInput: {
    borderWidth: 1,
    borderRadius: 15,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 17,
    fontFamily: FONTS.displayBold,
    fontVariant: ['tabular-nums'],
    marginBottom: 12,
  },
  catBudgetList: {
    gap: 7,
    marginBottom: 14,
  },
  catBudgetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 13,
    paddingHorizontal: 11,
    paddingVertical: 7,
    gap: 8,
  },
  catBudgetName: {
    fontSize: 13,
    fontFamily: FONTS.bodySemiBold,
  },
  catBudgetInput: {
    width: 96,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
    textAlign: 'right',
    fontSize: 13,
    fontFamily: FONTS.bodyBold,
    fontVariant: ['tabular-nums'],
  },
  budgetSaveBtn: {
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
  },
  budgetSaveText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontFamily: FONTS.bodyBold,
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
  overviewToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 99,
    borderWidth: 1,
  },
  overviewToggleText: {
    fontSize: 12,
    fontFamily: FONTS.bodyBold,
  },
  incomeBlock: {
    gap: 6,
  },
  incomeSummaryLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingLeft: 8,
    paddingRight: 8,
  },
  incomeSummaryLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  hideBalanceBtn: {
    padding: 4,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  incomeSummaryLabel: {
    fontSize: 12,
    fontFamily: FONTS.bodyMedium,
  },
  incomeSummaryVal: {
    fontFamily: FONTS.displayBold,
    fontVariant: ['tabular-nums'],
  },
  incomeSummaryDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  incomeRowBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 18,
    padding: 8,
    borderWidth: 1,
  },
  currencyBadge: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  currencyBadgeText: {
    fontSize: 15,
    fontFamily: FONTS.pageTitleHeavy,
  },
  incomeAmountInput: {
    width: 74,
    fontSize: 14,
    fontFamily: FONTS.bodyBold,
    paddingVertical: 6,
    fontVariant: ['tabular-nums'],
  },
  incomeBarDivider: {
    width: 1,
    height: 20,
  },
  incomeTitleInput: {
    flex: 1,
    minWidth: 0,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 13,
  },
  incomeAddBtn: {
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 12,
    flexShrink: 0,
  },
  incomeAddBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontFamily: FONTS.bodyBold,
  },
  pressed: {
    opacity: 0.85,
  },
  incomeHistoryTap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  monthChipBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 7,
  },
  monthChipText: {
    fontSize: 10.5,
    fontFamily: FONTS.bodyBold,
  },
  incomeScopeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 12,
  },
  incomeScopePill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
    borderWidth: 1,
  },
  incomeScopeText: {
    fontSize: 11.5,
    fontFamily: FONTS.bodySemiBold,
  },
  incomeScopeTotal: {
    marginLeft: 'auto',
    fontSize: 13.5,
    fontFamily: FONTS.displayBold,
    fontVariant: ['tabular-nums'],
  },
  momDeltaPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 6,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 99,
    borderWidth: 1,
  },
  momDeltaText: {
    fontSize: 11,
    fontFamily: FONTS.bodyBold,
  },
  incomeHistRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  incomeHistMiniBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 9,
  },
  incomeHistMiniText: {
    fontSize: 11.5,
    fontFamily: FONTS.bodyBold,
  },
  card: {
    borderRadius: 26,
    padding: 16,
    borderWidth: 1,
  },
  periodSegmentWrap: {
    marginBottom: 14,
  },
  metricRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 14,
  },
  metricCaption: {
    fontSize: 12,
    fontFamily: FONTS.bodySemiBold,
  },
  metricHero: {
    fontSize: 31,
    fontFamily: FONTS.displayBold,
    letterSpacing: -0.6,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  metricSub: {
    fontSize: 12,
    fontFamily: FONTS.bodySemiBold,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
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
  chartWrap: {
    marginTop: 4,
  },
  chartPlot: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 118,
    paddingTop: 10,
    paddingBottom: 6,
    borderBottomWidth: 1,
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
    height: '100%',
  },
  barTrack: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  barFill: {
    width: 18,
    borderRadius: 7,
  },
  barLabel: {
    fontSize: 11,
  },
  catBreakRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  catBreakLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  catBreakName: {
    fontSize: 13,
    fontFamily: FONTS.bodySemiBold,
  },
  catBreakAmt: {
    fontSize: 13,
    fontFamily: FONTS.bodyBold,
    fontVariant: ['tabular-nums'],
  },
  catBarTrack: {
    height: 5,
    borderRadius: 99,
    overflow: 'hidden',
  },
  catBarFill: {
    height: '100%',
    borderRadius: 99,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  cardHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  expandArrowBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fadeRowWrap: {
    position: 'relative',
    overflow: 'hidden',
  },
  bottomExpandArrow: {
    position: 'absolute',
    right: 0,
    bottom: 4,
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    flexShrink: 1,
    paddingRight: 8,
    fontSize: 16,
    fontFamily: FONTS.displayBold,
    includeFontPadding: false,
    letterSpacing: 0,
  },
  cardCount: {
    fontSize: 11.5,
    fontFamily: FONTS.bodySemiBold,
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 22,
    gap: 6,
  },
  emptyText: {
    fontSize: 13,
    fontFamily: FONTS.bodyMedium,
  },
  expenseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
  },
  catIconBox: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  expenseMid: {
    flex: 1,
  },
  expenseTitle: {
    fontSize: 14,
    fontFamily: FONTS.bodySemiBold,
  },
  expenseMeta: {
    fontSize: 11,
    fontFamily: FONTS.bodyRegular,
    marginTop: 2,
  },
  expenseRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  expenseAmount: {
    fontSize: 14,
    fontFamily: FONTS.bodyBold,
    fontVariant: ['tabular-nums'],
  },
  deleteBtn: {
    padding: 4,
  },
  fixedSub: {
    fontSize: 11.5,
    marginTop: 1,
    fontVariant: ['tabular-nums'],
  },
  linkAction: {
    fontSize: 13,
    fontFamily: FONTS.bodyBold,
  },
  fixedGroupBox: {
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
  },
  dueRecRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 15,
    borderWidth: 1,
  },
  fixedParentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 11,
  },
  fixedIconBox: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fixedTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  fixedTitle: {
    fontSize: 13.5,
    fontFamily: FONTS.bodyBold,
    flexShrink: 1,
  },
  childCountBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
  },
  childCountText: {
    fontSize: 10,
    fontFamily: FONTS.bodyBold,
  },
  fixedMeta: {
    fontSize: 11,
    marginTop: 2,
  },
  fixedRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  fixedAmount: {
    fontSize: 13.5,
    fontFamily: FONTS.pageTitleHeavy,
    fontVariant: ['tabular-nums'],
  },
  strikeText: {
    textDecorationLine: 'line-through',
  },
  childrenTree: {
    borderTopWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  childRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 14,
  },
  branchLine: {
    width: 2,
    height: 24,
    borderRadius: 2,
  },
  childTitle: {
    fontSize: 12.5,
    fontFamily: FONTS.bodySemiBold,
  },
  childMeta: {
    fontSize: 10.5,
    marginTop: 1,
  },
  childRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  childAmount: {
    fontSize: 12.5,
    fontFamily: FONTS.bodyBold,
    fontVariant: ['tabular-nums'],
  },
  addChildBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginTop: 4,
    marginLeft: 14,
    paddingVertical: 7,
    borderRadius: 11,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  addChildText: {
    fontSize: 11.5,
    fontFamily: FONTS.bodyBold,
  },
  expandHeaderBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  expenseMainPress: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  manageRecurringShortcut: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 18,
    borderWidth: 1,
    gap: 10,
  },
});
