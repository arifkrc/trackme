import type { ComponentProps } from 'react';
import type Ionicons from '@expo/vector-icons/Ionicons';

import type { ThemeMode } from '@/theme/colors';

export type IoniconsName = ComponentProps<typeof Ionicons>['name'];

export type HabitType = 'habit' | 'routine';
export type HabitFrequency = 'daily' | 'weekly' | 'monthly';

export interface HabitItem {
  id: string;
  title: string;
  type: HabitType;
  frequency?: HabitFrequency;
  /** For 'daily' habits/routines: repeat every N days (1..365, default 1 = every day). */
  intervalDays?: number;
  /** Anchor date (YYYY-MM-DD) when intervalDays > 1 started. */
  startDate?: string;
  /** Date (YYYY-MM-DD) when this habit starts applying; past dates before createdAt are never marked missed. */
  createdAt?: string;
  tag: string;
  color: string;
  steps?: string[];
}

export type GoalPeriod = 'weekly' | 'monthly' | 'yearly';

export interface GoalItem {
  id: string;
  title: string;
  period: GoalPeriod;
  current: number;
  target: number;
  unit: string;
}

export interface GoalArchiveEntry {
  id: string;
  title: string;
  period: GoalPeriod;
  achieved: number;
  target: number;
  unit: string;
  archivedAt: string; // YYYY-MM-DD
}

export interface SavingsGoalItem {
  id: string;
  title: string;
  target: number;
  saved: number;
  createdAt: string; // YYYY-MM-DD
}

export interface SavingsTransaction {
  id: string;
  goalId: string;
  goalTitle: string;
  /** Positive = deposit into jar, Negative = withdrawal from jar */
  amount: number;
  date: string; // YYYY-MM-DD
  /** When true, deducted from (or returned to) monthly spendable balance */
  deductFromBalance: boolean;
}

export interface IncomeEntry {
  id: string;
  title: string;
  amount: number;
  date: string; // YYYY-MM-DD
}

export type BuiltInExpenseCategoryId =
  | 'market'
  | 'yemek'
  | 'ulasim'
  | 'fatura'
  | 'kahve'
  | 'saglik'
  | 'eglence'
  | 'alisveris'
  | 'diger';

export type ExpenseCategoryId = BuiltInExpenseCategoryId | (string & {});

export interface ExpenseCategory {
  id: ExpenseCategoryId;
  label: string;
  icon: IoniconsName;
}

export const CATEGORY_ICON_CHOICES: readonly IoniconsName[] = [
  'cart-outline',
  'restaurant-outline',
  'cafe-outline',
  'bus-outline',
  'flash-outline',
  'medkit-outline',
  'film-outline',
  'bag-handle-outline',
  'barbell-outline',
  'school-outline',
  'paw-outline',
  'home-outline',
  'car-outline',
  'gift-outline',
  'game-controller-outline',
  'grid-outline',
];

export interface ExpenseEntry {
  id: string;
  title: string;
  amount: number;
  category: ExpenseCategoryId;
  date: string; // YYYY-MM-DD
}

export type RecurringFrequency = 'monthly' | 'weekly' | 'monthly_nth_weekday';
export type RecurringKind = 'expense' | 'income';

export interface RecurringPayment {
  id: string;
  title: string;
  amount: number;
  /** 'expense' (default) or 'income' (regular salary/receivable synced to incomes when checked) */
  kind?: RecurringKind;
  /**
   * 'monthly' (default) repeats on dayOfMonth;
   * 'weekly' repeats every week on dayOfWeek (0=Paz..6=Cmt);
   * 'monthly_nth_weekday' repeats on nthOfMonth (1..4 or -1 for last) + dayOfWeek (e.g. 3rd Monday)
   */
  frequency?: RecurringFrequency;
  dayOfMonth: number; // 1..31
  dayOfWeek?: number; // 0..6 (JS Date.getDay())
  /** 1..4 or -1 (Son) when frequency === 'monthly_nth_weekday' */
  nthOfMonth?: number;
  category: ExpenseCategoryId;
  paidMonths: string[]; // YYYY-MM (monthly & monthly_nth_weekday)
  paidDates?: string[]; // YYYY-MM-DD (weekly)
  /** Optional finite installment/occurrence count (undefined = indefinite) */
  totalInstallments?: number;
  /** Start anchor date (YYYY-MM-DD) used when totalInstallments > 0 */
  startDate?: string;
  /** Optional parent recurring payment ID for platform sub-subscriptions (e.g. YouTube -> Kanal Katıl) */
  parentId?: string;
}

export type NotificationSoundId = 'crystal' | 'droplet' | 'zen' | 'pulse' | 'default';

export interface NotificationSoundOption {
  id: NotificationSoundId;
  label: string;
  desc: string;
  file: string | null;
  channelId: string;
}

export const NOTIFICATION_SOUND_OPTIONS: readonly NotificationSoundOption[] = [
  {
    id: 'crystal',
    label: 'Kristal',
    desc: 'Parlak cam tınısı',
    file: 'crystal.wav',
    channelId: 'metracker_rem_crystal_v2',
  },
  {
    id: 'droplet',
    label: 'Su Damlası',
    desc: 'Yumuşak damla sesi',
    file: 'droplet.wav',
    channelId: 'metracker_rem_droplet_v2',
  },
  {
    id: 'zen',
    label: 'Zen Çanı',
    desc: 'Sakin armonik çan',
    file: 'zen.wav',
    channelId: 'metracker_rem_zen_v2',
  },
  {
    id: 'pulse',
    label: 'Modern Tık',
    desc: 'Net çift vuruş',
    file: 'pulse.wav',
    channelId: 'metracker_rem_pulse_v2',
  },
  {
    id: 'default',
    label: 'Sistem',
    desc: 'Cihaz varsayılanı',
    file: null,
    channelId: 'metracker_rem_default_v2',
  },
];

export function getNotificationSoundOption(
  id?: NotificationSoundId
): NotificationSoundOption {
  return (
    NOTIFICATION_SOUND_OPTIONS.find((s) => s.id === id) ??
    NOTIFICATION_SOUND_OPTIONS[0]
  );
}

export type ReminderTarget = 'habits' | 'payments';

export interface ReminderItem {
  id: string;
  label: string;
  time: string; // HH:MM
  enabled: boolean;
  /** Separate notification channel/content for routines vs due payments (defaults to 'habits') */
  target?: ReminderTarget;
}

export type CurrencyCode = 'TRY' | 'USD' | 'EUR' | 'GBP' | 'EGP' | 'AED' | 'SAR' | 'CHF';

export interface CurrencyOption {
  code: CurrencyCode;
  symbol: string;
  name: string;
}

export const CURRENCY_OPTIONS: CurrencyOption[] = [
  { code: 'TRY', symbol: '₺', name: 'Türk Lirası' },
  { code: 'USD', symbol: '$', name: 'ABD Doları' },
  { code: 'EUR', symbol: '€', name: 'Euro' },
  { code: 'GBP', symbol: '£', name: 'İngiliz Sterlini' },
  { code: 'EGP', symbol: 'E£', name: 'Mısır Poundu' },
  { code: 'AED', symbol: 'AED', name: 'BAE Dirhemi' },
  { code: 'SAR', symbol: 'SAR', name: 'Suudi Riyali' },
  { code: 'CHF', symbol: 'CHF', name: 'İsviçre Frangı' },
];

export function getCurrencyOption(code?: CurrencyCode): CurrencyOption {
  return CURRENCY_OPTIONS.find((c) => c.code === code) ?? CURRENCY_OPTIONS[0];
}

export interface CalendarVisibilityPrefs {
  /** Habit IDs hidden from the Calendar (still active in Zincir screen & score) */
  hiddenHabitIds?: string[];
  /** Expense category IDs hidden from the Calendar */
  hiddenCategoryIds?: ExpenseCategoryId[];
  /** Recurring payment/income IDs hidden from the Calendar */
  hiddenRecurringIds?: string[];
  /** Optional type-level switches (default: false = visible) */
  hideDailyExpenses?: boolean;
  hideIncomes?: boolean;
  hideSavings?: boolean;
  hideFreezeBadges?: boolean;
}

export interface AppPersistedState {
  habits: HabitItem[];
  /** dateKey (YYYY-MM-DD) -> array of completed habit IDs */
  completions: Record<string, string[]>;
  /** dateKey -> habitId -> boolean[] per routine step */
  routineStepState: Record<string, Record<string, boolean[]>>;
  goals: GoalItem[];
  goalHistory: GoalArchiveEntry[];
  incomes: IncomeEntry[];
  expenses: ExpenseEntry[];
  recurringPayments: RecurringPayment[];
  paymentGroups: string[];
  /** User-customizable expense categories (defaults to EXPENSE_CATEGORIES when omitted) */
  expenseCategories?: ExpenseCategory[];
  /** Optional monthly overall spending limit */
  monthlyBudget?: number;
  /** Optional per-category monthly spending limits */
  categoryBudgets?: Partial<Record<ExpenseCategoryId, number>>;
  /** Dedicated savings / piggy-bank goals shown on Finance screen */
  savingsGoals?: SavingsGoalItem[];
  /** Chronological log of kumbara deposits/withdrawals with monthly balance deduction flag */
  savingsTransactions?: SavingsTransaction[];
  userName: string;
  hasCompletedOnboarding: boolean;
  /** First launch / fresh start date (YYYY-MM-DD); chain starts from here without pre-install broken links. */
  installedAt?: string;
  reminders: ReminderItem[];
  notificationSound?: NotificationSoundId;
  paymentNotificationSound?: NotificationSoundId;
  /** Dates (YYYY-MM-DD) protected by Streak Freeze / Mola Hakkı (max 2 per calendar month) */
  freezeDates?: string[];
  /** User preferences for hiding specific habits/categories/payments on the Calendar */
  calendarVisibility?: CalendarVisibilityPrefs;
  /** Last offline JSON backup date (YYYY-MM-DD) */
  lastBackupAt?: string;
  themeMode: ThemeMode;
  currency: CurrencyCode;
}

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  { id: 'market', label: 'Market', icon: 'cart-outline' },
  { id: 'yemek', label: 'Yemek', icon: 'restaurant-outline' },
  { id: 'ulasim', label: 'Ulaşım', icon: 'bus-outline' },
  { id: 'fatura', label: 'Fatura', icon: 'flash-outline' },
  { id: 'kahve', label: 'Kahve', icon: 'cafe-outline' },
  { id: 'saglik', label: 'Sağlık', icon: 'medkit-outline' },
  { id: 'eglence', label: 'Eğlence', icon: 'film-outline' },
  { id: 'alisveris', label: 'Alışveriş', icon: 'bag-handle-outline' },
  { id: 'diger', label: 'Diğer', icon: 'grid-outline' },
];

export function getCategoryById(
  id: ExpenseCategoryId,
  customList?: ExpenseCategory[]
): ExpenseCategory {
  const list = customList && customList.length > 0 ? customList : EXPENSE_CATEGORIES;
  return (
    list.find((c) => c.id === id) ??
    EXPENSE_CATEGORIES.find((c) => c.id === id) ??
    list[list.length - 1] ??
    EXPENSE_CATEGORIES[EXPENSE_CATEGORIES.length - 1]
  );
}
