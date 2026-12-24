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

export interface IncomeEntry {
  id: string;
  title: string;
  amount: number;
  date: string; // YYYY-MM-DD
}

export type ExpenseCategoryId =
  | 'market'
  | 'yemek'
  | 'ulasim'
  | 'fatura'
  | 'kahve'
  | 'saglik'
  | 'eglence'
  | 'alisveris'
  | 'diger';

export interface ExpenseCategory {
  id: ExpenseCategoryId;
  label: string;
  icon: IoniconsName;
}

export interface ExpenseEntry {
  id: string;
  title: string;
  amount: number;
  category: ExpenseCategoryId;
  date: string; // YYYY-MM-DD
}

export type RecurringFrequency = 'monthly' | 'weekly';

export interface RecurringPayment {
  id: string;
  title: string;
  amount: number;
  /** 'monthly' (default) repeats on dayOfMonth; 'weekly' repeats every week on dayOfWeek (0=Paz..6=Cmt) */
  frequency?: RecurringFrequency;
  dayOfMonth: number; // 1..31
  dayOfWeek?: number; // 0..6 (JS Date.getDay())
  category: ExpenseCategoryId;
  paidMonths: string[]; // YYYY-MM (monthly)
  paidDates?: string[]; // YYYY-MM-DD (weekly)
  /** Optional parent recurring payment ID for platform sub-subscriptions (e.g. YouTube -> Kanal Katıl) */
  parentId?: string;
}

export interface ReminderItem {
  id: string;
  label: string;
  time: string; // HH:MM
  enabled: boolean;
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
  /** Optional monthly overall spending limit */
  monthlyBudget?: number;
  /** Optional per-category monthly spending limits */
  categoryBudgets?: Partial<Record<ExpenseCategoryId, number>>;
  userName: string;
  hasCompletedOnboarding: boolean;
  /** First launch / fresh start date (YYYY-MM-DD); chain starts from here without pre-install broken links. */
  installedAt?: string;
  reminders: ReminderItem[];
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

export function getCategoryById(id: ExpenseCategoryId): ExpenseCategory {
  return (
    EXPENSE_CATEGORIES.find((c) => c.id === id) ??
    EXPENSE_CATEGORIES[EXPENSE_CATEGORIES.length - 1]
  );
}
