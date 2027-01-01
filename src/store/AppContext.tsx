import React, {
  createContext,
  startTransition,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import * as Notifications from 'expo-notifications';
import { AppState, Platform } from 'react-native';

import { getPalette, type ThemeMode, type ThemePalette } from '@/theme/colors';
import {
  EXPENSE_CATEGORIES,
  type AppPersistedState,
  type CalendarVisibilityPrefs,
  type CurrencyCode,
  type ExpenseCategoryId,
  type GoalPeriod,
  type HabitFrequency,
  type HabitType,
  type IoniconsName,
  type NotificationSoundId,
  type RecurringFrequency,
  type RecurringKind,
  type ReminderTarget,
} from '@/types/app';
import { addDays, diffDays, getTodayDate, parseDateKey, toDateKey, toMonthKey } from '@/utils/dates';
import {
  ACTION_PREFIX_HABIT,
  ACTION_PREFIX_PAYMENT,
  configureForegroundNotificationHandler,
  playCompletionChime,
  syncScheduledReminders,
  updateInteractiveNotificationInPlace,
} from '@/utils/notifications';
import {
  getRecurringExpenseId,
  getRecurringFrequency,
  getRecurringIncomeId,
  getWeeklyOccurrenceDateKey,
  isRecurringIncome,
  parseRecurringExpenseId,
  parseRecurringIncomeId,
  resolveRecurringExpenseDate,
} from '@/utils/recurring';

let idCounter = 0;
function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}_${Date.now()}_${idCounter}`;
}

const STORAGE_KEY = 'metracker_expo_state_v1';
const COMPLETIONS_KEY = 'metracker_expo_completions_v1';

function scheduleIdle(cb: () => void): () => void {
  const g = globalThis as typeof globalThis & {
    requestIdleCallback?: (fn: () => void, opts?: { timeout?: number }) => number;
    cancelIdleCallback?: (id: number) => void;
  };
  if (typeof g.requestIdleCallback === 'function') {
    const id = g.requestIdleCallback(cb, { timeout: 600 });
    return () => g.cancelIdleCallback?.(id);
  }
  const timer = setTimeout(cb, 120);
  return () => clearTimeout(timer);
}

function splitPersistedPayloads(s: AppPersistedState): {
  coreJson: string;
  historyJson: string;
} {
  const { completions, routineStepState, ...core } = s;
  return {
    coreJson: JSON.stringify(core),
    historyJson: JSON.stringify({ completions, routineStepState }),
  };
}

function persistFullImmediate(s: AppPersistedState): Promise<void> {
  const { coreJson, historyJson } = splitPersistedPayloads(s);
  return AsyncStorage.multiSet([
    [STORAGE_KEY, coreJson],
    [COMPLETIONS_KEY, historyJson],
  ]).catch(() => {});
}

function triggerHaptic(kind: 'light' | 'medium' | 'success' = 'light') {
  if (Platform.OS === 'web') return;
  if (kind === 'success') {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  } else if (kind === 'medium') {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  } else {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  }
}

export function createEmptyState(
  userName: string,
  themeMode: ThemeMode = 'dark',
  currency: CurrencyCode = 'TRY'
): AppPersistedState {
  return {
    habits: [],
    completions: {},
    routineStepState: {},
    goals: [],
    goalHistory: [],
    incomes: [],
    expenses: [],
    recurringPayments: [],
    paymentGroups: [],
    savingsGoals: [],
    userName: userName.trim() || 'Kullanıcı',
    hasCompletedOnboarding: true,
    installedAt: toDateKey(getTodayDate()),
    reminders: [],
    notificationSound: 'crystal',
    paymentNotificationSound: 'droplet',
    themeMode,
    currency,
  };
}

export function createInitialSeedState(): AppPersistedState {
  const today = getTodayDate();
  const currentMonthKey = toMonthKey(today.getFullYear(), today.getMonth());

  const habits: AppPersistedState['habits'] = [
    {
      id: 'h1',
      title: '30 dk Kodlama / Proje',
      type: 'habit',
      frequency: 'daily',
      tag: 'Gelişim',
      color: '#007AFF',
    },
    {
      id: 'h2',
      title: 'Sabah Rutini Zinciri',
      type: 'routine',
      frequency: 'daily',
      tag: 'Rutin',
      color: '#2563EB',
      steps: ['500 ml Su İç', '10 dk Esneme', 'Günü Planla'],
    },
    {
      id: 'h3',
      title: '20 Sayfa Kitap Oku',
      type: 'habit',
      frequency: 'daily',
      tag: 'Zihin',
      color: '#0EA5E9',
    },
    {
      id: 'h4',
      title: '8.000 Adım Yürüyüş',
      type: 'habit',
      frequency: 'daily',
      tag: 'Sağlık',
      color: '#1D4ED8',
    },
    {
      id: 'h5',
      title: 'Haftalık Masa & Ev Düzeni',
      type: 'routine',
      frequency: 'weekly',
      tag: 'Rutin',
      color: '#3898FF',
      steps: ['Çalışma masasını topla', 'Haftalık planı gözden geçir'],
    },
    {
      id: 'h6',
      title: 'Aylık Bütçe & Abonelik Kontrolü',
      type: 'routine',
      frequency: 'monthly',
      tag: 'Finans',
      color: '#10B981',
      steps: ['Abonelikleri kontrol et', 'Tasarruf hedefini güncelle'],
    },
  ];

  const completions: Record<string, string[]> = {};
  const routineStepState: Record<string, Record<string, boolean[]>> = {};

  for (let offset = -355; offset <= 0; offset += 1) {
    const key = toDateKey(addDays(today, offset));
    if (offset === 0) {
      completions[key] = ['h1', 'h2'];
      routineStepState[key] = { h2: [true, true, true] };
      continue;
    }
    const hash = Math.abs(Math.sin((offset + 410) * 12.9898) * 43758.5453) % 1;
    if (offset === -3) {
      // Leave one realistic missed day in the current week so broken-link visual is visible
      completions[key] = [];
    } else if (offset >= -18) {
      completions[key] = offset % 5 === 0 ? ['h1', 'h2', 'h3'] : ['h1', 'h2', 'h3', 'h4'];
    } else if (hash > 0.18) {
      completions[key] = hash > 0.48 ? ['h1', 'h2', 'h3', 'h4'] : ['h1', 'h2', 'h3'];
    } else if (hash > 0.09) {
      completions[key] = ['h1', 'h2'];
    } else {
      completions[key] = [];
    }
  }

  return {
    habits,
    completions,
    routineStepState,
    goals: [
      { id: 'g1', title: 'Haftada 5 gün yürüyüş', period: 'weekly', current: 4, target: 5, unit: 'gün' },
      { id: 'g2', title: 'Aylık ₺8.000 birikim', period: 'monthly', current: 5600, target: 8000, unit: '₺' },
      { id: 'g3', title: 'Yılda 24 kitap bitir', period: 'yearly', current: 19, target: 24, unit: 'kitap' },
    ],
    goalHistory: [
      {
        id: 'gh1',
        title: 'Haftada 5 gün yürüyüş',
        period: 'weekly',
        achieved: 5,
        target: 5,
        unit: 'gün',
        archivedAt: toDateKey(addDays(today, -7)),
      },
      {
        id: 'gh2',
        title: 'Haftada 4 gün kodlama',
        period: 'weekly',
        achieved: 3,
        target: 4,
        unit: 'gün',
        archivedAt: toDateKey(addDays(today, -14)),
      },
      {
        id: 'gh3',
        title: 'Aylık ₺8.000 birikim',
        period: 'monthly',
        achieved: 7200,
        target: 8000,
        unit: '₺',
        archivedAt: toDateKey(addDays(today, -30)),
      },
    ],
    incomes: [
      { id: 'inc1', title: 'Aylık Maaş', amount: 52000, date: toDateKey(new Date(today.getFullYear(), today.getMonth(), 1)) },
      { id: 'inc2', title: 'Freelance İş', amount: 8500, date: toDateKey(addDays(today, -6)) },
    ],
    expenses: [
      { id: 'e1', title: 'Migros Haftalık Alışveriş', amount: 1480, category: 'market', date: toDateKey(today) },
      { id: 'e2', title: 'Filtre Kahve', amount: 145, category: 'kahve', date: toDateKey(today) },
      { id: 'e3', title: 'Akşam Yemeği', amount: 620, category: 'yemek', date: toDateKey(addDays(today, -1)) },
      { id: 'e4', title: 'Ulaşım Kartı Dolum', amount: 450, category: 'ulasim', date: toDateKey(addDays(today, -2)) },
      { id: 'e5', title: 'Elektrik Faturası', amount: 940, category: 'fatura', date: toDateKey(addDays(today, -5)) },
      { id: 'e6', title: 'Sinema Bileti', amount: 380, category: 'eglence', date: toDateKey(addDays(today, -8)) },
    ],
    recurringPayments: [
      { id: 'r1', title: 'Ev Kirası', amount: 18500, dayOfMonth: 5, category: 'fatura', paidMonths: [currentMonthKey] },
      { id: 'r2', title: 'Fiber İnternet', amount: 590, dayOfMonth: 15, category: 'fatura', paidMonths: [currentMonthKey] },
      { id: 'r_yt', title: 'YouTube', amount: 80, dayOfMonth: 12, category: 'eglence', paidMonths: [currentMonthKey] },
      { id: 'r_yt_1', title: 'Kanal Katıl · Barış Özcan', amount: 100, dayOfMonth: 18, category: 'eglence', paidMonths: [currentMonthKey], parentId: 'r_yt' },
      { id: 'r_yt_2', title: 'Kanal Katıl · Teknoseyir', amount: 75, dayOfMonth: 22, category: 'eglence', paidMonths: [], parentId: 'r_yt' },
      { id: 'r3', title: 'Apple iCloud+', amount: 129, dayOfMonth: Math.min(28, today.getDate()), category: 'eglence', paidMonths: [] },
      { id: 'r3_1', title: 'Apple Music', amount: 120, dayOfMonth: Math.min(28, today.getDate()), category: 'eglence', paidMonths: [], parentId: 'r3' },
      { id: 'r4', title: 'Spor Salonu', amount: 1650, dayOfMonth: 24, category: 'saglik', paidMonths: [] },
    ],
    paymentGroups: ['YouTube', 'Apple'],
    savingsGoals: [
      {
        id: 'sg_1',
        title: 'Tatil Kumbarası',
        target: 15000,
        saved: 6750,
        createdAt: toDateKey(addDays(today, -14)),
      },
    ],
    userName: 'Arif K.',
    hasCompletedOnboarding: false,
    installedAt: toDateKey(addDays(today, -364)),
    reminders: [
      { id: 'rem_1', label: 'Sabah Rutini', time: '09:00', enabled: true, target: 'habits' },
      { id: 'rem_2', label: 'Ödeme Takibi', time: '10:30', enabled: true, target: 'payments' },
    ],
    notificationSound: 'crystal',
    paymentNotificationSound: 'droplet',
    themeMode: 'dark',
    currency: 'TRY',
  };
}

export type ActiveModalType =
  | 'none'
  | 'habit'
  | 'goal'
  | 'expense'
  | 'recurring'
  | 'quickMenuHabits'
  | 'quickMenuFinance'
  | 'quickMenuAll';

interface ModalContextValue {
  activeModal: ActiveModalType;
  setActiveModal: (modal: ActiveModalType) => void;
  editingHabitId: string | null;
  openHabitModal: (editingId?: string) => void;
  editingExpenseId: string | null;
  openExpenseModal: (editingId?: string) => void;
  editingRecurringId: string | null;
  prefillParentTitle: string;
  openRecurringModal: (opts?: { editingId?: string; parentTitle?: string }) => void;
}

const ModalContext = createContext<ModalContextValue | null>(null);

interface ThemeContextValue {
  palette: ThemePalette;
  /** Rarely-changing display currency lives here so light subscribers (add modals) skip habit/finance updates */
  currency: CurrencyCode;
  setThemeMode: (mode: ThemeMode) => void;
  toggleThemeMode: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

type AppActionsValue = Omit<
  AppContextValue,
  'state' | 'palette' | 'isHydrated' | 'todayKey' | 'lastAddedId' | 'setThemeMode' | 'toggleThemeMode'
>;

const AppActionsContext = createContext<AppActionsValue | null>(null);

export interface AppContextValue {
  state: AppPersistedState;
  palette: ThemePalette;
  isHydrated: boolean;
  /** Reactive YYYY-MM-DD key that refreshes automatically after midnight when app resumes */
  todayKey: string;
  lastAddedId: string | null;
  setThemeMode: (mode: ThemeMode) => void;
  toggleThemeMode: () => void;
  setCurrency: (currency: CurrencyCode) => void;
  toggleHabitCompletion: (dateKey: string, habitId: string) => void;
  toggleRoutineStep: (dateKey: string, habitId: string, stepIndex: number) => void;
  toggleFreezeDate: (dateKey: string) => { ok: boolean; reason?: string };
  addHabit: (params: {
    title: string;
    type: HabitType;
    frequency?: HabitFrequency;
    intervalDays?: number;
    backfillPast?: boolean;
    tag?: string;
    steps?: string[];
  }) => void;
  updateHabit: (params: {
    id: string;
    title: string;
    type: HabitType;
    frequency?: HabitFrequency;
    intervalDays?: number;
    steps?: string[];
  }) => void;
  deleteHabit: (habitId: string) => void;
  addGoal: (params: { title: string; period: GoalPeriod; target: number; unit: string }) => void;
  incrementGoal: (goalId: string) => void;
  resetGoal: (goalId: string) => void;
  resetGoalsByPeriod: (period: GoalPeriod) => void;
  deleteGoal: (goalId: string) => void;
  addIncome: (params: { amount: number; title: string; date?: string }) => void;
  updateIncome: (params: { id: string; title: string; amount: number }) => void;
  deleteIncome: (incomeId: string) => void;
  addExpense: (params: {
    amount: number;
    title: string;
    category: ExpenseCategoryId;
    date?: string;
    alsoRecurring?: boolean;
    totalInstallments?: number;
  }) => void;
  updateExpense: (params: {
    id: string;
    amount: number;
    title: string;
    category: ExpenseCategoryId;
  }) => void;
  deleteExpense: (expenseId: string) => void;
  addRecurringPayment: (params: {
    title: string;
    amount: number;
    kind?: RecurringKind;
    dayOfMonth: number;
    frequency?: RecurringFrequency;
    dayOfWeek?: number;
    nthOfMonth?: number;
    totalInstallments?: number;
    category: ExpenseCategoryId;
    parentId?: string;
    parentTitle?: string;
  }) => void;
  updateRecurringPayment: (params: {
    id: string;
    title: string;
    amount: number;
    kind?: RecurringKind;
    dayOfMonth: number;
    frequency?: RecurringFrequency;
    dayOfWeek?: number;
    nthOfMonth?: number;
    totalInstallments?: number;
    category: ExpenseCategoryId;
    parentTitle?: string;
  }) => void;
  toggleRecurringPaid: (recurringId: string, monthKey: string, dateKey?: string) => void;
  deleteRecurringPayment: (recurringId: string) => void;
  setMonthlyBudget: (amount: number | undefined) => void;
  setCategoryBudget: (category: ExpenseCategoryId, amount: number | undefined) => void;
  addSavingsGoal: (params: { title: string; target: number; saved?: number }) => void;
  depositSavingsGoal: (
    goalId: string,
    delta: number,
    options?: { deductFromBalance?: boolean }
  ) => void;
  updateSavingsGoal: (params: { id: string; title: string; target: number; saved: number }) => void;
  deleteSavingsGoal: (goalId: string) => void;
  addPaymentGroup: (name: string) => void;
  deletePaymentGroup: (name: string) => void;
  addExpenseCategory: (label: string, icon: IoniconsName) => void;
  updateExpenseCategory: (id: string, label: string, icon: IoniconsName) => void;
  deleteExpenseCategory: (id: string) => void;
  addReminder: (params: { label: string; time: string; target?: ReminderTarget }) => void;
  toggleReminder: (reminderId: string) => void;
  deleteReminder: (reminderId: string) => void;
  setNotificationSound: (sound: NotificationSoundId, target?: ReminderTarget) => void;
  updateCalendarVisibility: (
    updater: (prev: CalendarVisibilityPrefs) => CalendarVisibilityPrefs
  ) => void;
  setUserName: (userName: string) => void;
  markBackupExported: () => void;
  importBackupState: (incoming: Partial<AppPersistedState>) => Promise<void>;
  resetWithFreshUser: (userName: string) => Promise<void>;
  resetDemoData: () => Promise<void>;
  completeOnboarding: (userName?: string) => void;
}

export interface AppStoreSnapshot {
  state: AppPersistedState;
  palette: ThemePalette;
  isHydrated: boolean;
  todayKey: string;
  lastAddedId: string | null;
}

interface StoreBridge {
  getSnapshot: () => AppStoreSnapshot;
  subscribe: (listener: () => void) => () => void;
}

const StoreBridgeContext = createContext<StoreBridge | null>(null);

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  // Start with a lightweight blank shell; only build the 355-day seed if AsyncStorage is empty!
  const [state, setState] = useState<AppPersistedState>(() =>
    createEmptyState('', 'dark', 'TRY')
  );
  const [isHydrated, setIsHydrated] = useState(false);
  const [todayKey, setTodayKey] = useState<string>(() => toDateKey(getTodayDate()));
  const [lastAddedId, setLastAddedId] = useState<string | null>(null);
  const lastAddedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [activeModal, setActiveModalRaw] = useState<ActiveModalType>('none');

  const markJustAdded = useCallback((id: string) => {
    if (lastAddedTimerRef.current) clearTimeout(lastAddedTimerRef.current);
    setLastAddedId(id);
    lastAddedTimerRef.current = setTimeout(() => {
      setLastAddedId((curr) => (curr === id ? null : curr));
    }, 850);
  }, []);
  const [editingHabitId, setEditingHabitId] = useState<string | null>(null);
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [editingRecurringId, setEditingRecurringId] = useState<string | null>(null);
  const [prefillParentTitle, setPrefillParentTitle] = useState('');

  const setActiveModal = useCallback((modal: ActiveModalType) => {
    setActiveModalRaw(modal);
    if (modal !== 'habit') {
      setEditingHabitId(null);
    }
    if (modal !== 'expense') {
      setEditingExpenseId(null);
    }
    if (modal !== 'recurring') {
      setEditingRecurringId(null);
      setPrefillParentTitle('');
    }
  }, []);

  const openHabitModal = useCallback((editingId?: string) => {
    setEditingHabitId(editingId ?? null);
    setActiveModalRaw('habit');
  }, []);

  const openExpenseModal = useCallback((editingId?: string) => {
    setEditingExpenseId(editingId ?? null);
    setActiveModalRaw('expense');
  }, []);

  const openRecurringModal = useCallback(
    (opts?: { editingId?: string; parentTitle?: string }) => {
      setEditingRecurringId(opts?.editingId ?? null);
      setPrefillParentTitle(opts?.parentTitle ?? '');
      setActiveModalRaw('recurring');
    },
    []
  );

  const modalValue = useMemo<ModalContextValue>(
    () => ({
      activeModal,
      setActiveModal,
      editingHabitId,
      openHabitModal,
      editingExpenseId,
      openExpenseModal,
      editingRecurringId,
      prefillParentTitle,
      openRecurringModal,
    }),
    [
      activeModal,
      setActiveModal,
      editingHabitId,
      openHabitModal,
      editingExpenseId,
      openExpenseModal,
      editingRecurringId,
      prefillParentTitle,
      openRecurringModal,
    ]
  );

  const palette = useMemo(() => getPalette(state.themeMode), [state.themeMode]);

  const setThemeMode = useCallback((mode: ThemeMode) => {
    triggerHaptic('light');
    setState((prev) => (prev.themeMode === mode ? prev : { ...prev, themeMode: mode }));
  }, []);

  const toggleThemeMode = useCallback(() => {
    triggerHaptic('light');
    setState((prev) => ({
      ...prev,
      themeMode: prev.themeMode === 'dark' ? 'light' : 'dark',
    }));
  }, []);

  useEffect(() => {
    configureForegroundNotificationHandler();
    if (Platform.OS === 'web') return;

    // Handle interactive ✓ / ↩ action buttons tapped directly in the notification shade!
    // Toggles the habit or recurring payment and updates the notification SILENTLY IN-PLACE
    // so it stays visible with ✓ + strikethrough (and undo button) until the user swipes it away.
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const actionId = response.actionIdentifier;
      if (
        !actionId ||
        actionId === Notifications.DEFAULT_ACTION_IDENTIFIER
      ) {
        return;
      }

      const notifId = response.notification.request.identifier;
      const rawData = (response.notification.request.content.data ?? {}) as {
        label?: string;
      };
      const today = getTodayDate();
      const todayKey = toDateKey(today);
      const monthKey = toMonthKey(today.getFullYear(), today.getMonth());

      if (actionId.startsWith(ACTION_PREFIX_HABIT)) {
        const habitId = actionId.slice(ACTION_PREFIX_HABIT.length);
        setState((prev) => {
          const dayList = prev.completions[todayKey] ?? [];
          const exists = dayList.includes(habitId);
          const nextDayList = exists
            ? dayList.filter((id) => id !== habitId)
            : [...dayList, habitId];
          const nextState: AppPersistedState = {
            ...prev,
            completions: {
              ...prev.completions,
              [todayKey]: nextDayList,
            },
          };
          updateInteractiveNotificationInPlace(
            notifId,
            'habits',
            nextState,
            rawData.label
          ).catch(() => {});
          return nextState;
        });
      } else if (actionId.startsWith(ACTION_PREFIX_PAYMENT)) {
        const recId = actionId.slice(ACTION_PREFIX_PAYMENT.length);
        setState((prev) => {
          const targetRec = prev.recurringPayments.find((r) => r.id === recId);
          if (!targetRec) return prev;
          const isWeekly = getRecurringFrequency(targetRec) === 'weekly';
          const periodKey = isWeekly
            ? todayKey
            : monthKey;
          const alreadyPaid = isWeekly
            ? Boolean(targetRec.paidDates?.includes(periodKey))
            : targetRec.paidMonths.includes(periodKey);
          const recIsIncome = isRecurringIncome(targetRec);
          const linkedExpenseId = getRecurringExpenseId(targetRec.id, periodKey);
          const linkedIncomeId = getRecurringIncomeId(targetRec.id, periodKey);

          const nextRecurring = prev.recurringPayments.map((r) => {
            if (r.id !== recId) return r;
            if (isWeekly) {
              const cur = r.paidDates ?? [];
              return {
                ...r,
                paidDates: alreadyPaid
                  ? cur.filter((d) => d !== periodKey)
                  : [...cur, periodKey],
              };
            }
            return {
              ...r,
              paidMonths: alreadyPaid
                ? r.paidMonths.filter((m) => m !== periodKey)
                : [...r.paidMonths, periodKey],
            };
          });

          let nextExpenses = prev.expenses;
          let nextIncomes = prev.incomes;
          if (recIsIncome) {
            if (alreadyPaid) {
              nextIncomes = prev.incomes.filter((inc) => inc.id !== linkedIncomeId);
            } else if (targetRec.amount > 0) {
              const exists = prev.incomes.some((inc) => inc.id === linkedIncomeId);
              if (!exists) {
                nextIncomes = [
                  {
                    id: linkedIncomeId,
                    title: targetRec.title,
                    amount: targetRec.amount,
                    date: resolveRecurringExpenseDate(targetRec, monthKey, todayKey),
                  },
                  ...prev.incomes,
                ];
              }
            }
          } else if (alreadyPaid) {
            nextExpenses = prev.expenses.filter((e) => e.id !== linkedExpenseId);
          } else if (targetRec.amount > 0) {
            const exists = prev.expenses.some((e) => e.id === linkedExpenseId);
            if (!exists) {
              nextExpenses = [
                {
                  id: linkedExpenseId,
                  title: targetRec.title,
                  amount: targetRec.amount,
                  category: targetRec.category,
                  date: resolveRecurringExpenseDate(targetRec, monthKey, todayKey),
                },
                ...prev.expenses,
              ];
            }
          }

          const nextState: AppPersistedState = {
            ...prev,
            recurringPayments: nextRecurring,
            expenses: nextExpenses,
            incomes: nextIncomes,
          };
          updateInteractiveNotificationInPlace(
            notifId,
            'payments',
            nextState,
            rawData.label
          ).catch(() => {});
          return nextState;
        });
      }
    });

    return () => sub.remove();
  }, []);

  const setCurrency = useCallback((currency: CurrencyCode) => {
    triggerHaptic('light');
    setState((prev) => ({ ...prev, currency }));
  }, []);

  const themeValue = useMemo<ThemeContextValue>(
    () => ({ palette, currency: state.currency, setThemeMode, toggleThemeMode }),
    [palette, state.currency, setThemeMode, toggleThemeMode]
  );

  // Latest state ref for pure haptic triggers outside setState updaters & background flush
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // Debounced native OS reminder scheduling: keeps notification content (only uncompleted habits & unpaid due payments)
  // and selected custom sound in sync without ever running on pure UI changes like Light <-> Dark theme toggles.
  useEffect(() => {
    if (!isHydrated) return;
    const timer = setTimeout(() => {
      syncScheduledReminders(stateRef.current).catch(() => {});
    }, 850);
    return () => clearTimeout(timer);
  }, [
    isHydrated,
    state.habits,
    state.completions,
    state.recurringPayments,
    state.expenses,
    state.incomes,
    state.reminders,
    state.notificationSound,
    state.paymentNotificationSound,
    state.currency,
  ]);

  // Track which storage slice (core vs heavy 355-day history) actually changed
  const lastSavedCoreRef = useRef<Omit<AppPersistedState, 'completions' | 'routineStepState'> | null>(
    null
  );
  const lastSavedHistoryRef = useRef<{
    completions: AppPersistedState['completions'];
    routineStepState: AppPersistedState['routineStepState'];
  } | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelIdleRef = useRef<(() => void) | null>(null);

  const flushDirtyStorage = useCallback(() => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (cancelIdleRef.current) {
      cancelIdleRef.current();
      cancelIdleRef.current = null;
    }

    const s = stateRef.current;
    const prevCore = lastSavedCoreRef.current;
    const prevHist = lastSavedHistoryRef.current;

    const historyDirty =
      !prevHist ||
      prevHist.completions !== s.completions ||
      prevHist.routineStepState !== s.routineStepState;

    const coreDirty =
      !prevCore ||
      prevCore.habits !== s.habits ||
      prevCore.goals !== s.goals ||
      prevCore.goalHistory !== s.goalHistory ||
      prevCore.incomes !== s.incomes ||
      prevCore.expenses !== s.expenses ||
      prevCore.recurringPayments !== s.recurringPayments ||
      prevCore.paymentGroups !== s.paymentGroups ||
      prevCore.expenseCategories !== s.expenseCategories ||
      prevCore.monthlyBudget !== s.monthlyBudget ||
      prevCore.categoryBudgets !== s.categoryBudgets ||
      prevCore.savingsGoals !== s.savingsGoals ||
      prevCore.savingsTransactions !== s.savingsTransactions ||
      prevCore.userName !== s.userName ||
      prevCore.hasCompletedOnboarding !== s.hasCompletedOnboarding ||
      prevCore.installedAt !== s.installedAt ||
      prevCore.reminders !== s.reminders ||
      prevCore.notificationSound !== s.notificationSound ||
      prevCore.paymentNotificationSound !== s.paymentNotificationSound ||
      prevCore.freezeDates !== s.freezeDates ||
      prevCore.calendarVisibility !== s.calendarVisibility ||
      prevCore.lastBackupAt !== s.lastBackupAt ||
      prevCore.themeMode !== s.themeMode ||
      prevCore.currency !== s.currency;

    if (!coreDirty && !historyDirty) return;

    const { completions, routineStepState, ...core } = s;
    const pairs: [string, string][] = [];
    if (coreDirty) {
      pairs.push([STORAGE_KEY, JSON.stringify(core)]);
      lastSavedCoreRef.current = core;
    }
    if (historyDirty) {
      pairs.push([COMPLETIONS_KEY, JSON.stringify({ completions, routineStepState })]);
      lastSavedHistoryRef.current = { completions, routineStepState };
    }
    if (pairs.length > 0) {
      AsyncStorage.multiSet(pairs).catch(() => {});
    }
  }, []);

  useEffect(() => {
    let active = true;
    AsyncStorage.multiGet([STORAGE_KEY, COMPLETIONS_KEY])
      .then((entries) => {
        if (!active) return;
        const rawCore = entries[0]?.[1];
        const rawHist = entries[1]?.[1];
        if (rawCore || rawHist) {
          const parsedCore = rawCore ? (JSON.parse(rawCore) as Partial<AppPersistedState>) : {};
          const parsedHist = rawHist
            ? (JSON.parse(rawHist) as Pick<
                Partial<AppPersistedState>,
                'completions' | 'routineStepState'
              >)
            : null;

          setState((prev) => {
            const hydrated: AppPersistedState = {
              ...prev,
              ...parsedCore,
              // Lossless migration: if split COMPLETIONS_KEY doesn't exist yet, fall back to legacy STORAGE_KEY
              completions:
                parsedHist?.completions ?? parsedCore.completions ?? prev.completions,
              routineStepState:
                parsedHist?.routineStepState ??
                parsedCore.routineStepState ??
                prev.routineStepState,
              // Existing persisted users from prior builds shouldn't be forced through first-launch setup again
              hasCompletedOnboarding:
                typeof parsedCore.hasCompletedOnboarding === 'boolean'
                  ? parsedCore.hasCompletedOnboarding
                  : true,
              reminders: Array.isArray(parsedCore.reminders)
                ? parsedCore.reminders
                : prev.reminders,
              paymentGroups: Array.isArray(parsedCore.paymentGroups)
                ? parsedCore.paymentGroups
                : prev.paymentGroups,
              goalHistory: Array.isArray(parsedCore.goalHistory)
                ? parsedCore.goalHistory
                : prev.goalHistory,
              currency: parsedCore.currency ?? prev.currency,
            };

            const { completions, routineStepState, ...coreOnly } = hydrated;
            lastSavedCoreRef.current = coreOnly;
            // If legacy single-key was read without COMPLETIONS_KEY, leave history unmarked so it migrates cleanly
            if (parsedHist) {
              lastSavedHistoryRef.current = { completions, routineStepState };
            }
            return hydrated;
          });
        } else {
          // Brand-new install: lazily build initial demo seed state once
          setState(createInitialSeedState());
        }
      })
      .catch(() => {
        if (active) setState(createInitialSeedState());
      })
      .finally(() => {
        if (active) setIsHydrated(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Debounced post-interaction persistence: never serializes JSON during an active animation!
  useEffect(() => {
    if (!isHydrated) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    if (cancelIdleRef.current) {
      cancelIdleRef.current();
      cancelIdleRef.current = null;
    }

    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      cancelIdleRef.current = scheduleIdle(() => {
        cancelIdleRef.current = null;
        flushDirtyStorage();
      });
    }, 500);

    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (cancelIdleRef.current) {
        cancelIdleRef.current();
        cancelIdleRef.current = null;
      }
    };
  }, [state, isHydrated, flushDirtyStorage]);

  // Flush dirty state on background & auto-refresh todayKey when returning after midnight (native + Web PWA)!
  useEffect(() => {
    if (Platform.OS === 'web') {
      if (typeof document === 'undefined' || typeof window === 'undefined') return;
      const onVisibility = () => {
        if (document.hidden) {
          flushDirtyStorage();
        } else {
          const freshKey = toDateKey(getTodayDate());
          setTodayKey((prev) => (prev === freshKey ? prev : freshKey));
        }
      };
      const onPageHide = () => {
        flushDirtyStorage();
      };
      document.addEventListener('visibilitychange', onVisibility);
      window.addEventListener('pagehide', onPageHide);
      return () => {
        document.removeEventListener('visibilitychange', onVisibility);
        window.removeEventListener('pagehide', onPageHide);
      };
    }
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background' || nextState === 'inactive') {
        flushDirtyStorage();
      } else if (nextState === 'active') {
        const freshKey = toDateKey(getTodayDate());
        setTodayKey((prev) => (prev === freshKey ? prev : freshKey));
      }
    });
    return () => sub.remove();
  }, [flushDirtyStorage]);

  const toggleFreezeDate = useCallback(
    (dateKey: string): { ok: boolean; reason?: string } => {
      const current = stateRef.current.freezeDates ?? [];
      const exists = current.includes(dateKey);
      if (exists) {
        triggerHaptic('light');
        setState((prev) => ({
          ...prev,
          freezeDates: (prev.freezeDates ?? []).filter((d) => d !== dateKey),
        }));
        return { ok: true };
      }

      const todayStr = toDateKey(getTodayDate());
      if (dateKey > todayStr) {
        triggerHaptic('medium');
        return {
          ok: false,
          reason: 'Gelecek günler için mola kullanılamaz.',
        };
      }

      const monthPrefix = dateKey.slice(0, 7);
      const usedThisMonth = current.filter((d) => d.startsWith(monthPrefix)).length;
      if (usedThisMonth >= 2) {
        triggerHaptic('medium');
        return {
          ok: false,
          reason: 'Bu ay için 2 mola hakkının tamamını kullandın.',
        };
      }

      triggerHaptic('success');
      setState((prev) => {
        const prevList = prev.freezeDates ?? [];
        if (prevList.includes(dateKey)) return prev;
        return {
          ...prev,
          freezeDates: [...prevList, dateKey],
        };
      });
      return { ok: true };
    },
    []
  );

  const toggleHabitCompletion = useCallback((dateKey: string, habitId: string) => {
    const wasDoneNow = (stateRef.current.completions[dateKey] ?? []).includes(habitId);
    triggerHaptic(wasDoneNow ? 'light' : 'success');

    setState((prev) => {
      const current = new Set(prev.completions[dateKey] ?? []);
      const wasDone = current.has(habitId);
      if (wasDone) {
        current.delete(habitId);
      } else {
        current.add(habitId);
      }

      const habit = prev.habits.find((h) => h.id === habitId);
      const nextStepState = { ...prev.routineStepState };
      if (habit?.type === 'routine' && habit.steps) {
        nextStepState[dateKey] = {
          ...(nextStepState[dateKey] ?? {}),
          [habitId]: habit.steps.map(() => !wasDone),
        };
      }

      return {
        ...prev,
        completions: {
          ...prev.completions,
          [dateKey]: Array.from(current),
        },
        routineStepState: nextStepState,
      };
    });
  }, []);

  const toggleRoutineStep = useCallback((dateKey: string, habitId: string, stepIndex: number) => {
    const currHabit = stateRef.current.habits.find((h) => h.id === habitId);
    if (currHabit?.steps && stepIndex >= 0 && stepIndex < currHabit.steps.length) {
      const wasCompletedNow = (stateRef.current.completions[dateKey] ?? []).includes(habitId);
      const existingSteps = stateRef.current.routineStepState[dateKey]?.[habitId];
      const nextStepsPreview = currHabit.steps.map((_, idx) =>
        existingSteps ? Boolean(existingSteps[idx]) : wasCompletedNow
      );
      nextStepsPreview[stepIndex] = !nextStepsPreview[stepIndex];
      triggerHaptic(nextStepsPreview.every(Boolean) ? 'success' : 'light');
    }

    setState((prev) => {
      const habit = prev.habits.find((h) => h.id === habitId);
      if (!habit || !habit.steps || stepIndex < 0 || stepIndex >= habit.steps.length) return prev;

      const daySteps = { ...(prev.routineStepState[dateKey] ?? {}) };
      const wasCompleted = (prev.completions[dateKey] ?? []).includes(habitId);
      const existingSteps = daySteps[habitId];
      const currentArr = habit.steps.map((_, idx) =>
        existingSteps ? Boolean(existingSteps[idx]) : wasCompleted
      );

      currentArr[stepIndex] = !currentArr[stepIndex];
      daySteps[habitId] = currentArr;

      const allDone = currentArr.every(Boolean);
      const dayCompletions = new Set(prev.completions[dateKey] ?? []);
      if (allDone) {
        dayCompletions.add(habitId);
      } else {
        dayCompletions.delete(habitId);
      }

      return {
        ...prev,
        completions: {
          ...prev.completions,
          [dateKey]: Array.from(dayCompletions),
        },
        routineStepState: {
          ...prev.routineStepState,
          [dateKey]: daySteps,
        },
      };
    });
  }, []);

  const addHabit = useCallback(
    (params: {
      title: string;
      type: HabitType;
      frequency?: HabitFrequency;
      intervalDays?: number;
      backfillPast?: boolean;
      tag?: string;
      steps?: string[];
    }) => {
      const title = params.title.trim();
      if (!title) return;
      triggerHaptic('medium');
      const frequency = params.frequency ?? 'daily';
      const clampedInterval =
        frequency === 'daily'
          ? Math.max(1, Math.min(365, Math.round(Number(params.intervalDays) || 1)))
          : 1;
      const newId = nextId('h');
      const today = getTodayDate();
      const todayKey = toDateKey(today);
      const shouldBackfill = Boolean(params.backfillPast);
      markJustAdded(newId);

      setState((prev) => {
        const originKey = prev.installedAt ?? todayKey;
        const effectiveCreatedAt = shouldBackfill ? originKey : todayKey;
        const startDate =
          clampedInterval > 1 ? effectiveCreatedAt : undefined;

        let nextCompletions = prev.completions;
        if (shouldBackfill && originKey < todayKey) {
          nextCompletions = { ...prev.completions };
          const originDate = parseDateKey(originKey);
          const spanDays = Math.min(365, Math.max(0, diffDays(today, originDate)));
          for (let d = 0; d < spanDays; d += 1) {
            if (clampedInterval > 1 && d % clampedInterval !== 0) continue;
            const dk = toDateKey(addDays(originDate, d));
            const existing = nextCompletions[dk] ?? [];
            if (!existing.includes(newId)) {
              nextCompletions[dk] = [...existing, newId];
            }
          }
        }

        return {
          ...prev,
          completions: nextCompletions,
          habits: [
            ...prev.habits,
            {
              id: newId,
              title,
              type: params.type,
              frequency,
              intervalDays: clampedInterval > 1 ? clampedInterval : undefined,
              startDate,
              createdAt: effectiveCreatedAt,
              tag:
                params.tag ||
                (frequency === 'weekly'
                  ? 'Haftalık'
                  : frequency === 'monthly'
                  ? 'Aylık'
                  : params.type === 'routine'
                  ? 'Rutin'
                  : 'Günlük'),
              color: params.type === 'routine' ? '#2563EB' : '#007AFF',
              steps:
                params.type === 'routine'
                  ? params.steps && params.steps.length > 0
                    ? params.steps
                    : ['1. Adım', '2. Adım']
                  : undefined,
            },
          ],
        };
      });
    },
    [markJustAdded]
  );

  const updateHabit = useCallback(
    (params: {
      id: string;
      title: string;
      type: HabitType;
      frequency?: HabitFrequency;
      intervalDays?: number;
      steps?: string[];
    }) => {
      const title = params.title.trim();
      if (!title) return;
      triggerHaptic('success');
      const frequency: HabitFrequency = params.frequency ?? 'daily';
      const clampedInterval =
        frequency === 'daily'
          ? Math.max(1, Math.min(365, Math.round(Number(params.intervalDays) || 1)))
          : 1;
      const todayKey = toDateKey(getTodayDate());

      setState((prev) => ({
        ...prev,
        habits: prev.habits.map((h) => {
          if (h.id !== params.id) return h;
          return {
            ...h,
            title,
            type: params.type,
            frequency,
            intervalDays: clampedInterval > 1 ? clampedInterval : undefined,
            startDate:
              clampedInterval > 1 ? h.startDate ?? h.createdAt ?? todayKey : undefined,
            tag:
              frequency === 'weekly'
                ? 'Haftalık'
                : frequency === 'monthly'
                ? 'Aylık'
                : params.type === 'routine'
                ? 'Rutin'
                : 'Günlük',
            color: params.type === 'routine' ? '#2563EB' : '#007AFF',
            steps:
              params.type === 'routine'
                ? params.steps && params.steps.length > 0
                  ? params.steps
                  : ['1. Adım', '2. Adım']
                : undefined,
          };
        }),
      }));
    },
    []
  );

  const deleteHabit = useCallback((habitId: string) => {
    triggerHaptic('light');
    setState((prev) => ({
      ...prev,
      habits: prev.habits.filter((h) => h.id !== habitId),
      calendarVisibility: prev.calendarVisibility?.hiddenHabitIds?.includes(habitId)
        ? {
            ...prev.calendarVisibility,
            hiddenHabitIds: prev.calendarVisibility.hiddenHabitIds.filter((id) => id !== habitId),
          }
        : prev.calendarVisibility,
    }));
  }, []);

  const addGoal = useCallback(
    (params: { title: string; period: GoalPeriod; target: number; unit: string }) => {
      const title = params.title.trim();
      if (!title) return;
      triggerHaptic('medium');
      const newId = nextId('g');
      markJustAdded(newId);
      setState((prev) => ({
        ...prev,
        goals: [
          ...prev.goals,
          {
            id: newId,
            title,
            period: params.period,
            current: 0,
            target: Math.max(1, params.target),
            unit: params.unit.trim() || 'adet',
          },
        ],
      }));
    },
    [markJustAdded]
  );

  const incrementGoal = useCallback((goalId: string) => {
    triggerHaptic('light');
    setState((prev) => ({
      ...prev,
      goals: prev.goals.map((g) => {
        if (g.id !== goalId) return g;
        const isMoneyUnit = ['₺', '$', '€', '£', 'E£', 'AED', 'SAR', 'CHF'].includes(g.unit);
        const step = isMoneyUnit ? 500 : 1;
        return { ...g, current: Math.min(g.target, g.current + step) };
      }),
    }));
  }, []);

  const resetGoal = useCallback((goalId: string) => {
    triggerHaptic('medium');
    const todayKey = toDateKey(getTodayDate());
    setState((prev) => {
      const target = prev.goals.find((g) => g.id === goalId);
      const nextHistory =
        target && target.current > 0
          ? [
              {
                id: nextId('gh'),
                title: target.title,
                period: target.period,
                achieved: target.current,
                target: target.target,
                unit: target.unit,
                archivedAt: todayKey,
              },
              ...(prev.goalHistory ?? []),
            ]
          : prev.goalHistory ?? [];

      return {
        ...prev,
        goalHistory: nextHistory,
        goals: prev.goals.map((g) => (g.id === goalId ? { ...g, current: 0 } : g)),
      };
    });
  }, []);

  const resetGoalsByPeriod = useCallback((period: GoalPeriod) => {
    triggerHaptic('medium');
    const todayKey = toDateKey(getTodayDate());
    setState((prev) => {
      const snapshots = prev.goals
        .filter((g) => g.period === period && g.current > 0)
        .map((g, idx) => ({
          id: `${nextId('gh')}_${idx}`,
          title: g.title,
          period: g.period,
          achieved: g.current,
          target: g.target,
          unit: g.unit,
          archivedAt: todayKey,
        }));

      return {
        ...prev,
        goalHistory: [...snapshots, ...(prev.goalHistory ?? [])],
        goals: prev.goals.map((g) => (g.period === period ? { ...g, current: 0 } : g)),
      };
    });
  }, []);

  const deleteGoal = useCallback((goalId: string) => {
    triggerHaptic('light');
    setState((prev) => ({
      ...prev,
      goals: prev.goals.filter((g) => g.id !== goalId),
    }));
  }, []);

  const addIncome = useCallback((params: { amount: number; title: string; date?: string }) => {
    if (!params.amount || params.amount <= 0) return;
    triggerHaptic('success');
    const date = params.date ?? toDateKey(getTodayDate());
    setState((prev) => ({
      ...prev,
      incomes: [
        {
          id: nextId('inc'),
          title: params.title.trim() || 'Gelir',
          amount: params.amount,
          date,
        },
        ...prev.incomes,
      ],
    }));
  }, []);

  const updateIncome = useCallback(
    (params: { id: string; title: string; amount: number }) => {
      const cleanTitle = params.title.trim();
      if (!cleanTitle || !params.amount || params.amount <= 0) return;
      triggerHaptic('light');
      setState((prev) => ({
        ...prev,
        incomes: prev.incomes.map((inc) =>
          inc.id === params.id
            ? { ...inc, title: cleanTitle, amount: params.amount }
            : inc
        ),
      }));
    },
    []
  );

  const deleteIncome = useCallback((incomeId: string) => {
    triggerHaptic('light');
    setState((prev) => {
      const parsedRec = parseRecurringIncomeId(incomeId);
      const nextRecurring = parsedRec
        ? prev.recurringPayments.map((r) => {
            if (r.id !== parsedRec.recId) return r;
            if (getRecurringFrequency(r) === 'weekly') {
              return {
                ...r,
                paidDates: (r.paidDates ?? []).filter((d) => d !== parsedRec.periodKey),
              };
            }
            return {
              ...r,
              paidMonths: r.paidMonths.filter((m) => m !== parsedRec.periodKey),
            };
          })
        : prev.recurringPayments;

      return {
        ...prev,
        incomes: prev.incomes.filter((i) => i.id !== incomeId),
        recurringPayments: nextRecurring,
      };
    });
  }, []);

  const addExpense = useCallback(
    (params: {
      amount: number;
      title: string;
      category: ExpenseCategoryId;
      date?: string;
      alsoRecurring?: boolean;
      totalInstallments?: number;
    }) => {
      if (!params.amount || params.amount <= 0 || !params.title.trim()) return;
      triggerHaptic('success');
      const today = getTodayDate();
      const date = params.date ?? toDateKey(today);
      const targetDate = params.date ? parseDateKey(params.date) : today;
      const monthKey = toMonthKey(targetDate.getFullYear(), targetDate.getMonth());
      const cleanInstallments =
        params.totalInstallments && params.totalInstallments > 0
          ? Math.min(60, Math.round(params.totalInstallments))
          : undefined;
      const newExpId = nextId('exp');
      markJustAdded(newExpId);

      setState((prev) => ({
        ...prev,
        expenses: [
          {
            id: newExpId,
            title: params.title.trim(),
            amount: params.amount,
            category: params.category,
            date,
          },
          ...prev.expenses,
        ],
        recurringPayments: params.alsoRecurring
          ? [
              ...prev.recurringPayments,
              {
                id: nextId('rec'),
                title: params.title.trim(),
                amount: params.amount,
                frequency: 'monthly',
                dayOfMonth: targetDate.getDate(),
                category: params.category,
                paidMonths: [monthKey],
                paidDates: [],
                totalInstallments: cleanInstallments,
                startDate: cleanInstallments ? date : undefined,
              },
            ]
          : prev.recurringPayments,
      }));
    },
    [markJustAdded]
  );

  const updateExpense = useCallback(
    (params: {
      id: string;
      amount: number;
      title: string;
      category: ExpenseCategoryId;
    }) => {
      const cleanTitle = params.title.trim();
      if (!cleanTitle || params.amount <= 0) return;
      triggerHaptic('success');
      setState((prev) => ({
        ...prev,
        expenses: prev.expenses.map((e) =>
          e.id === params.id
            ? {
                ...e,
                title: cleanTitle,
                amount: params.amount,
                category: params.category,
              }
            : e
        ),
      }));
    },
    []
  );

  const deleteExpense = useCallback((expenseId: string) => {
    triggerHaptic('light');
    setState((prev) => {
      const parsedRec = parseRecurringExpenseId(expenseId);
      const nextRecurring = parsedRec
        ? prev.recurringPayments.map((r) => {
            if (r.id !== parsedRec.recId) return r;
            if (getRecurringFrequency(r) === 'weekly') {
              return {
                ...r,
                paidDates: (r.paidDates ?? []).filter((d) => d !== parsedRec.periodKey),
              };
            }
            return {
              ...r,
              paidMonths: r.paidMonths.filter((m) => m !== parsedRec.periodKey),
            };
          })
        : prev.recurringPayments;

      return {
        ...prev,
        expenses: prev.expenses.filter((e) => e.id !== expenseId),
        recurringPayments: nextRecurring,
      };
    });
  }, []);

  const addRecurringPayment = useCallback(
    (params: {
      title: string;
      amount: number;
      kind?: RecurringKind;
      dayOfMonth: number;
      frequency?: RecurringFrequency;
      dayOfWeek?: number;
      nthOfMonth?: number;
      totalInstallments?: number;
      category: ExpenseCategoryId;
      parentId?: string;
      parentTitle?: string;
    }) => {
      const cleanTitle = params.title.trim();
      if (!cleanTitle || params.amount < 0) return;
      const cleanKind: RecurringKind = params.kind === 'income' ? 'income' : 'expense';
      const cleanFreq: RecurringFrequency =
        params.frequency === 'weekly'
          ? 'weekly'
          : params.frequency === 'monthly_nth_weekday'
          ? 'monthly_nth_weekday'
          : 'monthly';
      const cleanDay = Math.min(31, Math.max(1, Math.round(params.dayOfMonth)));
      const cleanWeekday =
        cleanFreq === 'weekly' || cleanFreq === 'monthly_nth_weekday'
          ? Math.min(6, Math.max(0, Math.round(params.dayOfWeek ?? getTodayDate().getDay())))
          : undefined;
      const cleanNth =
        cleanFreq === 'monthly_nth_weekday'
          ? params.nthOfMonth === -1
            ? -1
            : Math.min(4, Math.max(1, Math.round(params.nthOfMonth ?? 1)))
          : undefined;
      const cleanInstallments =
        params.totalInstallments && params.totalInstallments > 0
          ? Math.min(60, Math.round(params.totalInstallments))
          : undefined;
      const cleanParentTitle = cleanKind === 'income' ? '' : params.parentTitle?.trim() ?? '';
      triggerHaptic('success');
      const newRecId = nextId('rec');
      const todayKey = toDateKey(getTodayDate());
      markJustAdded(newRecId);

      setState((prev) => {
        let nextList = [...prev.recurringPayments];
        let resolvedParentId = cleanKind === 'income' ? undefined : params.parentId || undefined;

        if (!resolvedParentId && cleanParentTitle) {
          const matchedParent = nextList.find(
            (r) =>
              !r.parentId &&
              r.title.trim().toLowerCase() === cleanParentTitle.toLowerCase()
          );
          if (matchedParent) {
            resolvedParentId = matchedParent.id;
          } else {
            const newParentId = nextId('rec_p');
            nextList = [
              {
                id: newParentId,
                title: cleanParentTitle,
                amount: 0,
                dayOfMonth: cleanDay,
                category: params.category,
                paidMonths: [],
              },
              ...nextList,
            ];
            resolvedParentId = newParentId;
          }
        }

        return {
          ...prev,
          recurringPayments: [
            ...nextList,
            {
              id: newRecId,
              title: cleanTitle,
              amount: params.amount,
              kind: cleanKind,
              frequency: cleanFreq,
              dayOfMonth: cleanDay,
              dayOfWeek: cleanWeekday,
              nthOfMonth: cleanNth,
              totalInstallments: cleanInstallments,
              startDate: cleanInstallments ? todayKey : undefined,
              category: params.category,
              paidMonths: [],
              paidDates: [],
              parentId: resolvedParentId,
            },
          ],
        };
      });
    },
    [markJustAdded]
  );

  const updateRecurringPayment = useCallback(
    (params: {
      id: string;
      title: string;
      amount: number;
      kind?: RecurringKind;
      dayOfMonth: number;
      frequency?: RecurringFrequency;
      dayOfWeek?: number;
      nthOfMonth?: number;
      totalInstallments?: number;
      category: ExpenseCategoryId;
      parentTitle?: string;
    }) => {
      const cleanTitle = params.title.trim();
      if (!cleanTitle || params.amount < 0) return;
      const cleanKind: RecurringKind = params.kind === 'income' ? 'income' : 'expense';
      const cleanFreq: RecurringFrequency =
        params.frequency === 'weekly'
          ? 'weekly'
          : params.frequency === 'monthly_nth_weekday'
          ? 'monthly_nth_weekday'
          : 'monthly';
      const cleanDay = Math.min(31, Math.max(1, Math.round(params.dayOfMonth)));
      const cleanWeekday =
        cleanFreq === 'weekly' || cleanFreq === 'monthly_nth_weekday'
          ? Math.min(6, Math.max(0, Math.round(params.dayOfWeek ?? getTodayDate().getDay())))
          : undefined;
      const cleanNth =
        cleanFreq === 'monthly_nth_weekday'
          ? params.nthOfMonth === -1
            ? -1
            : Math.min(4, Math.max(1, Math.round(params.nthOfMonth ?? 1)))
          : undefined;
      const cleanInstallments =
        params.totalInstallments && params.totalInstallments > 0
          ? Math.min(60, Math.round(params.totalInstallments))
          : undefined;
      const cleanParentTitle = cleanKind === 'income' ? '' : params.parentTitle?.trim() ?? '';
      const todayKey = toDateKey(getTodayDate());
      triggerHaptic('success');

      setState((prev) => {
        const prevItem = prev.recurringPayments.find((r) => r.id === params.id);
        const ownsChildren = prev.recurringPayments.some((r) => r.parentId === params.id);
        let nextList = [...prev.recurringPayments];
        let resolvedParentId: string | undefined;

        if (!ownsChildren && cleanParentTitle) {
          const matchedParent = nextList.find(
            (r) =>
              r.id !== params.id &&
              !r.parentId &&
              r.title.trim().toLowerCase() === cleanParentTitle.toLowerCase()
          );
          if (matchedParent) {
            resolvedParentId = matchedParent.id;
          } else {
            const newParentId = nextId('rec_p');
            nextList = [
              {
                id: newParentId,
                title: cleanParentTitle,
                amount: 0,
                dayOfMonth: cleanDay,
                category: params.category,
                paidMonths: [],
              },
              ...nextList,
            ];
            resolvedParentId = newParentId;
          }
        }

        let updatedList = nextList.map((r) =>
          r.id === params.id
            ? {
                ...r,
                title: cleanTitle,
                amount: params.amount,
                kind: cleanKind,
                frequency: cleanFreq,
                dayOfMonth: cleanDay,
                dayOfWeek: cleanWeekday,
                nthOfMonth: cleanNth,
                totalInstallments: cleanInstallments,
                startDate: cleanInstallments ? r.startDate ?? todayKey : undefined,
                category: params.category,
                parentId: ownsChildren ? undefined : resolvedParentId,
              }
            : r
        );

        // If moving a child out of a ₺0 parent folder left that folder empty, clean it up cleanly
        if (prevItem?.parentId && prevItem.parentId !== resolvedParentId) {
          const oldParent = updatedList.find((r) => r.id === prevItem.parentId);
          const stillHasChildren = updatedList.some((r) => r.parentId === prevItem.parentId);
          if (oldParent && oldParent.amount <= 0 && !stillHasChildren) {
            updatedList = updatedList.filter((r) => r.id !== oldParent.id);
          }
        }

        return {
          ...prev,
          recurringPayments: updatedList,
        };
      });
    },
    []
  );

  const toggleRecurringPaid = useCallback(
    (recurringId: string, monthKey: string, dateKey?: string) => {
      const currentTarget = stateRef.current.recurringPayments.find((r) => r.id === recurringId);
      if (currentTarget) {
        const currIsWeekly = getRecurringFrequency(currentTarget) === 'weekly';
        const currPeriodKey = currIsWeekly
          ? dateKey ?? getWeeklyOccurrenceDateKey(currentTarget, getTodayDate())
          : monthKey;
        const currAlreadyPaid = currIsWeekly
          ? Boolean(currentTarget.paidDates?.includes(currPeriodKey))
          : currentTarget.paidMonths.includes(currPeriodKey);
        if (!currAlreadyPaid) {
          playCompletionChime();
        }
      }
      triggerHaptic('medium');
      setState((prev) => {
        const target = prev.recurringPayments.find((r) => r.id === recurringId);
        if (!target) return prev;

        const isWeekly = getRecurringFrequency(target) === 'weekly';
        const periodKey = isWeekly
          ? dateKey ?? getWeeklyOccurrenceDateKey(target, getTodayDate())
          : monthKey;
        const alreadyPaid = isWeekly
          ? Boolean(target.paidDates?.includes(periodKey))
          : target.paidMonths.includes(periodKey);

        const nextRecurringPayments = prev.recurringPayments.map((r) => {
          if (r.id !== recurringId) return r;
          if (isWeekly) {
            const currentDates = r.paidDates ?? [];
            return {
              ...r,
              paidDates: alreadyPaid
                ? currentDates.filter((d) => d !== periodKey)
                : [...currentDates, periodKey],
            };
          }
          return {
            ...r,
            paidMonths: alreadyPaid
              ? r.paidMonths.filter((m) => m !== periodKey)
              : [...r.paidMonths, periodKey],
          };
        });

        // Sync with incomes (for recurring income) or expenses (for recurring expense)
        if (isRecurringIncome(target)) {
          const linkedIncomeId = getRecurringIncomeId(target.id, periodKey);
          let nextIncomes = prev.incomes;
          if (alreadyPaid) {
            nextIncomes = prev.incomes.filter((i) => i.id !== linkedIncomeId);
          } else if (target.amount > 0) {
            const exists = prev.incomes.some((i) => i.id === linkedIncomeId);
            if (!exists) {
              nextIncomes = [
                {
                  id: linkedIncomeId,
                  title: target.title,
                  amount: target.amount,
                  date: resolveRecurringExpenseDate(target, monthKey, dateKey),
                },
                ...prev.incomes,
              ];
            }
          }
          return {
            ...prev,
            recurringPayments: nextRecurringPayments,
            incomes: nextIncomes,
          };
        }

        const linkedExpenseId = getRecurringExpenseId(target.id, periodKey);
        let nextExpenses = prev.expenses;
        if (alreadyPaid) {
          nextExpenses = prev.expenses.filter((e) => e.id !== linkedExpenseId);
        } else if (target.amount > 0) {
          const exists = prev.expenses.some((e) => e.id === linkedExpenseId);
          if (!exists) {
            const expenseDate = resolveRecurringExpenseDate(target, monthKey, dateKey);
            nextExpenses = [
              {
                id: linkedExpenseId,
                title: target.title,
                amount: target.amount,
                category: target.category,
                date: expenseDate,
              },
              ...prev.expenses,
            ];
          }
        }

        return {
          ...prev,
          recurringPayments: nextRecurringPayments,
          expenses: nextExpenses,
        };
      });
    },
    []
  );

  const deleteRecurringPayment = useCallback((recurringId: string) => {
    triggerHaptic('light');
    setState((prev) => {
      const target = prev.recurringPayments.find((r) => r.id === recurringId);
      const removedIds = new Set(
        prev.recurringPayments
          .filter((r) => r.id === recurringId || r.parentId === recurringId)
          .map((r) => r.id)
      );
      let remaining = prev.recurringPayments.filter((r) => !removedIds.has(r.id));

      // If deleting the last child of a ₺0 parent folder container (e.g. YouTube), clean up that empty folder too
      if (target?.parentId) {
        const parentItem = remaining.find((r) => r.id === target.parentId);
        const stillHasChildren = remaining.some((r) => r.parentId === target.parentId);
        if (parentItem && parentItem.amount <= 0 && !stillHasChildren) {
          removedIds.add(parentItem.id);
          remaining = remaining.filter((r) => r.id !== parentItem.id);
        }
      }

      return {
        ...prev,
        recurringPayments: remaining,
        calendarVisibility: prev.calendarVisibility?.hiddenRecurringIds?.some((id) =>
          removedIds.has(id)
        )
          ? {
              ...prev.calendarVisibility,
              hiddenRecurringIds: prev.calendarVisibility.hiddenRecurringIds.filter(
                (id) => !removedIds.has(id)
              ),
            }
          : prev.calendarVisibility,
      };
    });
  }, []);

  const setMonthlyBudget = useCallback((amount: number | undefined) => {
    triggerHaptic('light');
    setState((prev) => ({
      ...prev,
      monthlyBudget: amount && amount > 0 ? Math.round(amount * 100) / 100 : undefined,
    }));
  }, []);

  const setCategoryBudget = useCallback(
    (category: ExpenseCategoryId, amount: number | undefined) => {
      triggerHaptic('light');
      setState((prev) => {
        const next = { ...(prev.categoryBudgets ?? {}) };
        if (amount && amount > 0) {
          next[category] = Math.round(amount * 100) / 100;
        } else {
          delete next[category];
        }
        return {
          ...prev,
          categoryBudgets: next,
        };
      });
    },
    []
  );

  const addSavingsGoal = useCallback(
    (params: { title: string; target: number; saved?: number }) => {
      const cleanTitle = params.title.trim();
      if (!cleanTitle || params.target <= 0) return;
      triggerHaptic('success');
      const newId = nextId('sg');
      markJustAdded(newId);
      setState((prev) => ({
        ...prev,
        savingsGoals: [
          ...(prev.savingsGoals ?? []),
          {
            id: newId,
            title: cleanTitle,
            target: Math.round(params.target * 100) / 100,
            saved: Math.max(0, Math.round((params.saved ?? 0) * 100) / 100),
            createdAt: toDateKey(getTodayDate()),
          },
        ],
      }));
    },
    [markJustAdded]
  );

  const depositSavingsGoal = useCallback(
    (goalId: string, delta: number, options?: { deductFromBalance?: boolean }) => {
      if (!delta) return;
      const deductFromBalance = options?.deductFromBalance ?? true;
      triggerHaptic(delta > 0 ? 'medium' : 'light');
      if (delta > 0) {
        playCompletionChime();
      }
      const todayDateKey = toDateKey(getTodayDate());
      setState((prev) => {
        const targetGoal = (prev.savingsGoals ?? []).find((g) => g.id === goalId);
        if (!targetGoal) return prev;
        const nextSaved = Math.max(0, Math.round((targetGoal.saved + delta) * 100) / 100);
        const appliedDelta = Math.round((nextSaved - targetGoal.saved) * 100) / 100;
        if (appliedDelta === 0) return prev;

        const nextTx = {
          id: nextId('stx'),
          goalId,
          goalTitle: targetGoal.title,
          amount: appliedDelta,
          date: todayDateKey,
          deductFromBalance,
        };

        return {
          ...prev,
          savingsGoals: (prev.savingsGoals ?? []).map((g) =>
            g.id === goalId ? { ...g, saved: nextSaved } : g
          ),
          savingsTransactions: [nextTx, ...(prev.savingsTransactions ?? [])],
        };
      });
    },
    []
  );

  const updateSavingsGoal = useCallback(
    (params: { id: string; title: string; target: number; saved: number }) => {
      const cleanTitle = params.title.trim();
      if (!cleanTitle || params.target <= 0) return;
      triggerHaptic('success');
      setState((prev) => ({
        ...prev,
        savingsGoals: (prev.savingsGoals ?? []).map((g) =>
          g.id === params.id
            ? {
                ...g,
                title: cleanTitle,
                target: Math.round(params.target * 100) / 100,
                saved: Math.max(0, Math.round(params.saved * 100) / 100),
              }
            : g
        ),
      }));
    },
    []
  );

  const deleteSavingsGoal = useCallback((goalId: string) => {
    triggerHaptic('light');
    setState((prev) => ({
      ...prev,
      savingsGoals: (prev.savingsGoals ?? []).filter((g) => g.id !== goalId),
      savingsTransactions: (prev.savingsTransactions ?? []).filter(
        (tx) => tx.goalId !== goalId
      ),
    }));
  }, []);

  const addPaymentGroup = useCallback((name: string) => {
    const clean = name.trim();
    if (!clean) return;
    triggerHaptic('medium');
    setState((prev) => {
      const exists = prev.paymentGroups.some(
        (g) => g.toLowerCase() === clean.toLowerCase()
      );
      if (exists) return prev;
      return {
        ...prev,
        paymentGroups: [...prev.paymentGroups, clean],
      };
    });
  }, []);

  const deletePaymentGroup = useCallback((name: string) => {
    triggerHaptic('light');
    setState((prev) => ({
      ...prev,
      paymentGroups: prev.paymentGroups.filter((g) => g !== name),
    }));
  }, []);

  const addExpenseCategory = useCallback((label: string, icon: IoniconsName) => {
    const clean = label.trim();
    if (!clean) return;
    triggerHaptic('medium');
    setState((prev) => {
      const current =
        prev.expenseCategories && prev.expenseCategories.length > 0
          ? prev.expenseCategories
          : [...EXPENSE_CATEGORIES];
      const exists = current.some(
        (c) => c.label.toLowerCase() === clean.toLowerCase()
      );
      if (exists) return prev;
      return {
        ...prev,
        expenseCategories: [
          ...current,
          { id: nextId('cat'), label: clean, icon },
        ],
      };
    });
  }, []);

  const updateExpenseCategory = useCallback(
    (id: string, label: string, icon: IoniconsName) => {
      const clean = label.trim();
      if (!clean) return;
      triggerHaptic('light');
      setState((prev) => {
        const current =
          prev.expenseCategories && prev.expenseCategories.length > 0
            ? prev.expenseCategories
            : [...EXPENSE_CATEGORIES];
        return {
          ...prev,
          expenseCategories: current.map((c) =>
            c.id === id ? { ...c, label: clean, icon } : c
          ),
        };
      });
    },
    []
  );

  const deleteExpenseCategory = useCallback((id: string) => {
    triggerHaptic('light');
    setState((prev) => {
      const current =
        prev.expenseCategories && prev.expenseCategories.length > 0
          ? prev.expenseCategories
          : [...EXPENSE_CATEGORIES];
      if (current.length <= 1) return prev;
      let nextCatBudgets = prev.categoryBudgets;
      if (nextCatBudgets && id in nextCatBudgets) {
        nextCatBudgets = { ...nextCatBudgets };
        delete nextCatBudgets[id];
      }
      return {
        ...prev,
        expenseCategories: current.filter((c) => c.id !== id),
        categoryBudgets: nextCatBudgets,
        calendarVisibility: prev.calendarVisibility?.hiddenCategoryIds?.includes(id)
          ? {
              ...prev.calendarVisibility,
              hiddenCategoryIds: prev.calendarVisibility.hiddenCategoryIds.filter(
                (cid) => cid !== id
              ),
            }
          : prev.calendarVisibility,
      };
    });
  }, []);

  const addReminder = useCallback(
    (params: { label: string; time: string; target?: ReminderTarget }) => {
      const target: ReminderTarget = params.target === 'payments' ? 'payments' : 'habits';
      const label =
        params.label.trim() || (target === 'payments' ? 'Ödeme Takibi' : 'Rutin Hatırlatıcı');
      const time = params.time.trim() || '13:00';
      triggerHaptic('medium');
      const newId = nextId('rem');
      markJustAdded(newId);
      setState((prev) => ({
        ...prev,
        reminders: [
          ...prev.reminders,
          { id: newId, label, time, enabled: true, target },
        ].sort((a, b) => a.time.localeCompare(b.time)),
      }));
    },
    [markJustAdded]
  );

  const toggleReminder = useCallback((reminderId: string) => {
    triggerHaptic('light');
    setState((prev) => ({
      ...prev,
      reminders: prev.reminders.map((r) =>
        r.id === reminderId ? { ...r, enabled: !r.enabled } : r
      ),
    }));
  }, []);

  const deleteReminder = useCallback((reminderId: string) => {
    triggerHaptic('light');
    setState((prev) => ({
      ...prev,
      reminders: prev.reminders.filter((r) => r.id !== reminderId),
    }));
  }, []);

  const setNotificationSound = useCallback(
    (sound: NotificationSoundId, target: ReminderTarget = 'habits') => {
      triggerHaptic('light');
      setState((prev) => ({
        ...prev,
        ...(target === 'payments'
          ? { paymentNotificationSound: sound }
          : { notificationSound: sound }),
      }));
    },
    []
  );

  const importBackupState = useCallback(async (incoming: Partial<AppPersistedState>) => {
    triggerHaptic('success');
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    if (cancelIdleRef.current) cancelIdleRef.current();
    setState((prev) => {
      const safeNum = (v: unknown, fallback = 0) => {
        const n = Number(v);
        return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : fallback;
      };
      const safeSignedNum = (v: unknown) => {
        const n = Number(v);
        return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
      };

      const cleanHabits = Array.isArray(incoming.habits)
        ? incoming.habits.filter(
            (h): h is AppPersistedState['habits'][number] =>
              Boolean(h && typeof h === 'object' && typeof h.id === 'string' && typeof h.title === 'string')
          )
        : prev.habits;

      const cleanExpenses = Array.isArray(incoming.expenses)
        ? incoming.expenses
            .filter(
              (e): e is AppPersistedState['expenses'][number] =>
                Boolean(e && typeof e === 'object' && typeof e.id === 'string' && typeof e.date === 'string')
            )
            .map((e) => ({ ...e, amount: safeNum(e.amount) }))
        : prev.expenses;

      const cleanIncomes = Array.isArray(incoming.incomes)
        ? incoming.incomes
            .filter(
              (i): i is AppPersistedState['incomes'][number] =>
                Boolean(i && typeof i === 'object' && typeof i.id === 'string' && typeof i.date === 'string')
            )
            .map((i) => ({ ...i, amount: safeNum(i.amount) }))
        : prev.incomes;

      const cleanRecurring = Array.isArray(incoming.recurringPayments)
        ? incoming.recurringPayments
            .filter(
              (r): r is AppPersistedState['recurringPayments'][number] =>
                Boolean(r && typeof r === 'object' && typeof r.id === 'string' && typeof r.title === 'string')
            )
            .map((r) => ({
              ...r,
              amount: safeNum(r.amount),
              dayOfMonth: Math.min(31, Math.max(1, Math.round(Number(r.dayOfMonth) || 1))),
              paidMonths: Array.isArray(r.paidMonths) ? r.paidMonths : [],
              paidDates: Array.isArray(r.paidDates) ? r.paidDates : [],
            }))
        : prev.recurringPayments;

      const cleanSavingsGoals = Array.isArray(incoming.savingsGoals)
        ? incoming.savingsGoals
            .filter(
              (g): g is NonNullable<AppPersistedState['savingsGoals']>[number] =>
                Boolean(g && typeof g === 'object' && typeof g.id === 'string' && typeof g.title === 'string')
            )
            .map((g) => ({
              ...g,
              target: Math.max(1, safeNum(g.target, 1)),
              saved: safeNum(g.saved),
            }))
        : prev.savingsGoals ?? [];

      const cleanSavingsTxs = Array.isArray(incoming.savingsTransactions)
        ? incoming.savingsTransactions
            .filter(
              (tx): tx is NonNullable<AppPersistedState['savingsTransactions']>[number] =>
                Boolean(tx && typeof tx === 'object' && typeof tx.id === 'string' && typeof tx.date === 'string')
            )
            .map((tx) => ({ ...tx, amount: safeSignedNum(tx.amount) }))
        : prev.savingsTransactions ?? [];

      const merged: AppPersistedState = {
        ...prev,
        ...incoming,
        habits: cleanHabits,
        completions:
          incoming.completions && typeof incoming.completions === 'object'
            ? incoming.completions
            : prev.completions,
        routineStepState:
          incoming.routineStepState && typeof incoming.routineStepState === 'object'
            ? incoming.routineStepState
            : prev.routineStepState,
        goals: Array.isArray(incoming.goals)
          ? incoming.goals.filter((g) => Boolean(g && typeof g === 'object' && typeof g.id === 'string'))
          : prev.goals,
        goalHistory: Array.isArray(incoming.goalHistory)
          ? incoming.goalHistory.filter((g) => Boolean(g && typeof g === 'object' && typeof g.id === 'string'))
          : prev.goalHistory,
        incomes: cleanIncomes,
        expenses: cleanExpenses,
        recurringPayments: cleanRecurring,
        paymentGroups: Array.isArray(incoming.paymentGroups)
          ? incoming.paymentGroups.filter((g): g is string => typeof g === 'string' && g.trim().length > 0)
          : prev.paymentGroups,
        expenseCategories:
          Array.isArray(incoming.expenseCategories) && incoming.expenseCategories.length > 0
            ? incoming.expenseCategories.filter(
                (c) => Boolean(c && typeof c === 'object' && typeof c.id === 'string' && typeof c.label === 'string')
              )
            : prev.expenseCategories,
        monthlyBudget:
          typeof incoming.monthlyBudget === 'number' && Number.isFinite(incoming.monthlyBudget)
            ? safeNum(incoming.monthlyBudget) || undefined
            : prev.monthlyBudget,
        categoryBudgets:
          incoming.categoryBudgets && typeof incoming.categoryBudgets === 'object'
            ? incoming.categoryBudgets
            : prev.categoryBudgets,
        savingsGoals: cleanSavingsGoals,
        savingsTransactions: cleanSavingsTxs,
        freezeDates: Array.isArray(incoming.freezeDates)
          ? incoming.freezeDates.filter((d): d is string => typeof d === 'string')
          : prev.freezeDates ?? [],
        calendarVisibility:
          incoming.calendarVisibility && typeof incoming.calendarVisibility === 'object'
            ? incoming.calendarVisibility
            : prev.calendarVisibility,
        reminders: Array.isArray(incoming.reminders)
          ? incoming.reminders.filter((r) => Boolean(r && typeof r === 'object' && typeof r.id === 'string' && typeof r.time === 'string'))
          : prev.reminders,
        notificationSound: incoming.notificationSound ?? prev.notificationSound,
        paymentNotificationSound:
          incoming.paymentNotificationSound ?? prev.paymentNotificationSound,
        lastBackupAt: incoming.lastBackupAt ?? prev.lastBackupAt,
        hasCompletedOnboarding: true,
        installedAt: incoming.installedAt ?? prev.installedAt ?? toDateKey(getTodayDate()),
        userName: (incoming.userName?.trim() || prev.userName || 'Kullanıcı').slice(0, 28),
        currency: incoming.currency ?? prev.currency,
        themeMode: incoming.themeMode ?? prev.themeMode,
      };
      const { completions, routineStepState, ...coreOnly } = merged;
      lastSavedCoreRef.current = coreOnly;
      lastSavedHistoryRef.current = { completions, routineStepState };
      persistFullImmediate(merged);
      return merged;
    });
  }, []);

  const resetWithFreshUser = useCallback(async (userName: string) => {
    triggerHaptic('success');
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    if (cancelIdleRef.current) cancelIdleRef.current();
    setState((prev) => {
      const fresh = createEmptyState(userName.trim().slice(0, 28) || 'Kullanıcı', prev.themeMode, prev.currency);
      const { completions, routineStepState, ...coreOnly } = fresh;
      lastSavedCoreRef.current = coreOnly;
      lastSavedHistoryRef.current = { completions, routineStepState };
      persistFullImmediate(fresh);
      return fresh;
    });
  }, []);

  const resetDemoData = useCallback(async () => {
    triggerHaptic('medium');
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    if (cancelIdleRef.current) cancelIdleRef.current();
    const seed = createInitialSeedState();
    const { completions, routineStepState, ...coreOnly } = seed;
    lastSavedCoreRef.current = coreOnly;
    lastSavedHistoryRef.current = { completions, routineStepState };
    await persistFullImmediate(seed);
    setState(seed);
  }, []);

  const updateCalendarVisibility = useCallback(
    (updater: (prev: CalendarVisibilityPrefs) => CalendarVisibilityPrefs) => {
      triggerHaptic('light');
      setState((prev) => ({
        ...prev,
        calendarVisibility: updater(prev.calendarVisibility ?? {}),
      }));
    },
    []
  );

  const markBackupExported = useCallback(() => {
    setState((prev) => ({
      ...prev,
      lastBackupAt: toDateKey(getTodayDate()),
    }));
  }, []);

  const setUserName = useCallback((userName: string) => {
    const cleaned = userName.trim().slice(0, 28);
    if (!cleaned) return;
    triggerHaptic('light');
    setState((prev) => ({
      ...prev,
      userName: cleaned,
    }));
  }, []);

  const completeOnboarding = useCallback((userName?: string) => {
    triggerHaptic('success');
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    if (cancelIdleRef.current) cancelIdleRef.current();
    setState((prev) => {
      const cleaned = (userName?.trim() || prev.userName).slice(0, 28);
      // Keep demo data intact on first launch; user can clear demo data anytime from Profil -> Ayarlar
      const next: AppPersistedState = {
        ...prev,
        userName: cleaned,
        hasCompletedOnboarding: true,
        installedAt: prev.installedAt ?? toDateKey(getTodayDate()),
      };
      const { completions, routineStepState, ...coreOnly } = next;
      lastSavedCoreRef.current = coreOnly;
      lastSavedHistoryRef.current = { completions, routineStepState };
      persistFullImmediate(next);
      return next;
    });
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      state,
      palette,
      isHydrated,
      todayKey,
      lastAddedId,
      setThemeMode,
      toggleThemeMode,
      setCurrency,
      toggleHabitCompletion,
      toggleRoutineStep,
      toggleFreezeDate,
      addHabit,
      updateHabit,
      deleteHabit,
      addGoal,
      incrementGoal,
      resetGoal,
      resetGoalsByPeriod,
      deleteGoal,
      addIncome,
      updateIncome,
      deleteIncome,
      addExpense,
      updateExpense,
      deleteExpense,
      addRecurringPayment,
      updateRecurringPayment,
      toggleRecurringPaid,
      deleteRecurringPayment,
      setMonthlyBudget,
      setCategoryBudget,
      addSavingsGoal,
      depositSavingsGoal,
      updateSavingsGoal,
      deleteSavingsGoal,
      addPaymentGroup,
      deletePaymentGroup,
      addExpenseCategory,
      updateExpenseCategory,
      deleteExpenseCategory,
      addReminder,
      toggleReminder,
      deleteReminder,
      setNotificationSound,
      updateCalendarVisibility,
      setUserName,
      markBackupExported,
      importBackupState,
      resetWithFreshUser,
      resetDemoData,
      completeOnboarding,
    }),
    [
      state,
      palette,
      isHydrated,
      todayKey,
      lastAddedId,
      setThemeMode,
      toggleThemeMode,
      setCurrency,
      toggleHabitCompletion,
      toggleRoutineStep,
      toggleFreezeDate,
      addHabit,
      updateHabit,
      deleteHabit,
      addGoal,
      incrementGoal,
      resetGoal,
      resetGoalsByPeriod,
      deleteGoal,
      addIncome,
      updateIncome,
      deleteIncome,
      addExpense,
      updateExpense,
      deleteExpense,
      addRecurringPayment,
      updateRecurringPayment,
      toggleRecurringPaid,
      deleteRecurringPayment,
      setMonthlyBudget,
      setCategoryBudget,
      addSavingsGoal,
      depositSavingsGoal,
      updateSavingsGoal,
      deleteSavingsGoal,
      addPaymentGroup,
      deletePaymentGroup,
      addExpenseCategory,
      updateExpenseCategory,
      deleteExpenseCategory,
      addReminder,
      toggleReminder,
      deleteReminder,
      setNotificationSound,
      updateCalendarVisibility,
      setUserName,
      markBackupExported,
      importBackupState,
      resetWithFreshUser,
      resetDemoData,
      completeOnboarding,
    ]
  );

  const actionsValue = useMemo<AppActionsValue>(
    () => ({
      setCurrency,
      toggleHabitCompletion,
      toggleRoutineStep,
      toggleFreezeDate,
      addHabit,
      updateHabit,
      deleteHabit,
      addGoal,
      incrementGoal,
      resetGoal,
      resetGoalsByPeriod,
      deleteGoal,
      addIncome,
      updateIncome,
      deleteIncome,
      addExpense,
      updateExpense,
      deleteExpense,
      addRecurringPayment,
      updateRecurringPayment,
      toggleRecurringPaid,
      deleteRecurringPayment,
      setMonthlyBudget,
      setCategoryBudget,
      addSavingsGoal,
      depositSavingsGoal,
      updateSavingsGoal,
      deleteSavingsGoal,
      addPaymentGroup,
      deletePaymentGroup,
      addExpenseCategory,
      updateExpenseCategory,
      deleteExpenseCategory,
      addReminder,
      toggleReminder,
      deleteReminder,
      setNotificationSound,
      updateCalendarVisibility,
      setUserName,
      markBackupExported,
      importBackupState,
      resetWithFreshUser,
      resetDemoData,
      completeOnboarding,
    }),
    [
      setCurrency,
      toggleHabitCompletion,
      toggleRoutineStep,
      toggleFreezeDate,
      addHabit,
      updateHabit,
      deleteHabit,
      addGoal,
      incrementGoal,
      resetGoal,
      resetGoalsByPeriod,
      deleteGoal,
      addIncome,
      updateIncome,
      deleteIncome,
      addExpense,
      updateExpense,
      deleteExpense,
      addRecurringPayment,
      updateRecurringPayment,
      toggleRecurringPaid,
      deleteRecurringPayment,
      setMonthlyBudget,
      setCategoryBudget,
      addSavingsGoal,
      depositSavingsGoal,
      updateSavingsGoal,
      deleteSavingsGoal,
      addPaymentGroup,
      deletePaymentGroup,
      addExpenseCategory,
      updateExpenseCategory,
      deleteExpenseCategory,
      addReminder,
      toggleReminder,
      deleteReminder,
      setNotificationSound,
      updateCalendarVisibility,
      setUserName,
      markBackupExported,
      importBackupState,
      resetWithFreshUser,
      resetDemoData,
      completeOnboarding,
    ]
  );

  // Pub-sub bridge powering fine-grained useAppSelector subscribers (zero extra renders!)
  const snapshotRef = useRef<AppStoreSnapshot>({
    state,
    palette,
    isHydrated,
    todayKey,
    lastAddedId,
  });
  const listenersRef = useRef<Set<() => void>>(new Set());
  const storeBridge = useMemo<StoreBridge>(
    () => ({
      getSnapshot: () => snapshotRef.current,
      subscribe: (listener: () => void) => {
        listenersRef.current.add(listener);
        return () => {
          listenersRef.current.delete(listener);
        };
      },
    }),
    []
  );

  // Sync snapshot & notify selector subscribers after commit
  useEffect(() => {
    snapshotRef.current = { state, palette, isHydrated, todayKey, lastAddedId };
    listenersRef.current.forEach((l) => l());
  }, [state, palette, isHydrated, todayKey, lastAddedId]);

  return (
    <StoreBridgeContext.Provider value={storeBridge}>
      <ThemeContext.Provider value={themeValue}>
        <AppActionsContext.Provider value={actionsValue}>
          <AppContext.Provider value={value}>
            <ModalContext.Provider value={modalValue}>{children}</ModalContext.Provider>
          </AppContext.Provider>
        </AppActionsContext.Provider>
      </ThemeContext.Provider>
    </StoreBridgeContext.Provider>
  );
}

/**
 * Fine-grained external-store selector hook:
 * Re-renders the caller ONLY when `selector(snapshot)` returns a different value (Object.is).
 */
export function useAppSelector<T>(selector: (snapshot: AppStoreSnapshot) => T): T {
  const bridge = useContext(StoreBridgeContext);
  if (!bridge) {
    throw new Error('useAppSelector must be used inside AppProvider');
  }
  return useSyncExternalStore(
    bridge.subscribe,
    () => selector(bridge.getSnapshot()),
    () => selector(bridge.getSnapshot())
  );
}

export function useAppActions(): AppActionsValue {
  const ctx = useContext(AppActionsContext);
  if (!ctx) {
    throw new Error('useAppActions must be used inside AppProvider');
  }
  return ctx;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside AppProvider');
  }
  return ctx;
}

export function useAppStore(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useAppStore must be used inside AppProvider');
  }
  return ctx;
}

export function useModalStore(): ModalContextValue {
  const ctx = useContext(ModalContext);
  if (!ctx) {
    throw new Error('useModalStore must be used inside AppProvider');
  }
  return ctx;
}

/**
 * True Context-Level Tab Isolation for pre-mounted PagerView tabs:
 * - Active tab receives live ThemeContext & AppContext synchronously (0ms latency).
 * - Off-screen tabs stay FROZEN on the exact Frame 0 of a theme switch or data tap so
 *   NONE of their children (SpiralChainView's 90+ SVGs, 42 Calendar cells, charts, etc.)
 *   re-render during the visible screen's animation!
 * - After a theme crossfade finishes (~320ms), off-screen tabs silently catch up
 *   one-by-one ordered by neighbor distance via startTransition so swiping never flashes.
 */
export function TabIsolationProvider({
  isActive,
  tabIndex,
  activeIndex,
  children,
}: {
  isActive: boolean;
  tabIndex: number;
  activeIndex: number;
  children: React.ReactNode;
}) {
  const liveTheme = useTheme();
  const liveApp = useAppStore();

  const [settled, setSettled] = useState(() => ({
    theme: liveTheme,
    app: liveApp,
  }));

  if (isActive && (settled.theme !== liveTheme || settled.app !== liveApp)) {
    setSettled({ theme: liveTheme, app: liveApp });
  }

  useEffect(() => {
    if (isActive) return;
    if (settled.theme.palette === liveTheme.palette) return;
    const dist = Math.abs(tabIndex - activeIndex);
    const delayMs = 320 + Math.max(0, dist - 1) * 85;
    const timer = setTimeout(() => {
      startTransition(() => {
        setSettled({ theme: liveTheme, app: liveApp });
      });
    }, delayMs);
    return () => clearTimeout(timer);
  }, [isActive, settled.theme.palette, liveTheme, liveApp, tabIndex, activeIndex]);

  const exposedTheme = isActive ? liveTheme : settled.theme;
  const exposedApp = isActive ? liveApp : settled.app;

  return (
    <ThemeContext.Provider value={exposedTheme}>
      <AppContext.Provider value={exposedApp}>{children}</AppContext.Provider>
    </ThemeContext.Provider>
  );
}
