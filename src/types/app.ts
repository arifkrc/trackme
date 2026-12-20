import type { ComponentProps } from 'react';
import type { Ionicons } from '@expo/vector-icons';

import type { ThemeMode } from '@/theme/colors';

export type IoniconsName = ComponentProps<typeof Ionicons>['name'];

export type HabitType = 'habit' | 'routine';
export type HabitFrequency = 'daily' | 'weekly' | 'monthly';

export interface HabitItem {
  id: string;
  title: string;
  type: HabitType;
  frequency?: HabitFrequency;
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

export interface RecurringPayment {
  id: string;
  title: string;
  amount: number;
  dayOfMonth: number; // 1..31
  category: ExpenseCategoryId;
  paidMonths: string[]; // YYYY-MM
  /** Optional parent recurring payment ID for platform sub-subscriptions (e.g. YouTube -> Kanal Katıl) */
  parentId?: string;
}

export interface ReminderItem {
  id: string;
  label: string;
  time: string; // HH:MM
  enabled: boolean;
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
  userName: string;
  reminders: ReminderItem[];
  themeMode: ThemeMode;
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
