import type { RecurringFrequency, RecurringPayment } from '@/types/app';
import { DAYS_FULL_TR, toDateKey } from '@/utils/dates';

export const RECURRING_EXPENSE_PREFIX = 'rec_exp__';

export function getRecurringFrequency(rec: RecurringPayment): RecurringFrequency {
  return rec.frequency === 'weekly' ? 'weekly' : 'monthly';
}

export function getRecurringExpenseId(recId: string, periodKey: string): string {
  return `${RECURRING_EXPENSE_PREFIX}${recId}__${periodKey}`;
}

export function parseRecurringExpenseId(
  expenseId: string
): { recId: string; periodKey: string } | null {
  if (!expenseId.startsWith(RECURRING_EXPENSE_PREFIX)) return null;
  const parts = expenseId.split('__');
  if (parts.length !== 3 || !parts[1] || !parts[2]) return null;
  return { recId: parts[1], periodKey: parts[2] };
}

export function isRecurringExpenseEntry(expenseId: string): boolean {
  return expenseId.startsWith(RECURRING_EXPENSE_PREFIX);
}

/** Returns true if this recurring payment is scheduled on the given date. */
export function isRecurringDueOnDate(rec: RecurringPayment, date: Date): boolean {
  if (rec.amount <= 0) return false;
  if (getRecurringFrequency(rec) === 'weekly') {
    const targetWeekday = rec.dayOfWeek ?? 1;
    return date.getDay() === targetWeekday;
  }
  const daysInMonth = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const clampedTarget = Math.min(rec.dayOfMonth, daysInMonth);
  return date.getDate() === clampedTarget;
}

/**
 * Returns the nearest/active occurrence dateKey (YYYY-MM-DD) for a weekly recurring payment
 * relative to a reference date (defaults to the current week's matching weekday).
 */
export function getWeeklyOccurrenceDateKey(rec: RecurringPayment, refDate: Date): string {
  const targetWeekday = rec.dayOfWeek ?? 1;
  // Convert JS Sun=0..Sat=6 to Mon=0..Sun=6 so weeks start Monday in TR
  const refMon = (refDate.getDay() + 6) % 7;
  const targetMon = (targetWeekday + 6) % 7;
  const d = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
  d.setDate(d.getDate() + (targetMon - refMon));
  return toDateKey(d);
}

/** Resolves the exact YYYY-MM-DD date string to use when recording a paid recurring payment as an expense. */
export function resolveRecurringExpenseDate(
  rec: RecurringPayment,
  monthKey: string,
  dateKey?: string
): string {
  if (dateKey) return dateKey;
  if (getRecurringFrequency(rec) === 'weekly') {
    return getWeeklyOccurrenceDateKey(rec, new Date());
  }
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr) || new Date().getFullYear();
  const m = Number(mStr) || new Date().getMonth() + 1;
  const daysInMonth = new Date(y, m, 0).getDate();
  const day = Math.min(Math.max(1, rec.dayOfMonth), daysInMonth);
  return `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Returns true if the recurring payment is marked paid for the given period (YYYY-MM for monthly, YYYY-MM-DD for weekly). */
export function isRecurringPaidForPeriod(
  rec: RecurringPayment,
  monthKey: string,
  dateKey?: string
): boolean {
  if (getRecurringFrequency(rec) === 'weekly') {
    const key = dateKey ?? getWeeklyOccurrenceDateKey(rec, new Date());
    return Boolean(rec.paidDates?.includes(key));
  }
  return rec.paidMonths.includes(monthKey);
}

export function getRecurringScheduleLabel(rec: RecurringPayment): string {
  if (getRecurringFrequency(rec) === 'weekly') {
    const dayName = DAYS_FULL_TR[rec.dayOfWeek ?? 1] ?? 'Pazartesi';
    return `Her ${dayName}`;
  }
  return `Her ayın ${rec.dayOfMonth}. günü`;
}

export function getRecurringMonthlyEstimate(rec: RecurringPayment): number {
  if (getRecurringFrequency(rec) === 'weekly') {
    return rec.amount * 4;
  }
  return rec.amount;
}
