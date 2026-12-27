import type { RecurringFrequency, RecurringPayment } from '@/types/app';
import {
  addDays,
  DAYS_FULL_TR,
  diffDays,
  MONTHS_TR,
  parseDateKey,
  toDateKey,
} from '@/utils/dates';

export const RECURRING_EXPENSE_PREFIX = 'rec_exp__';
export const RECURRING_INCOME_PREFIX = 'rec_inc__';

export function getRecurringFrequency(rec: RecurringPayment): RecurringFrequency {
  if (rec.frequency === 'weekly') return 'weekly';
  if (rec.frequency === 'monthly_nth_weekday') return 'monthly_nth_weekday';
  return 'monthly';
}

export function isRecurringIncome(rec: RecurringPayment): boolean {
  return rec.kind === 'income';
}

export function getRecurringExpenseId(recId: string, periodKey: string): string {
  return `${RECURRING_EXPENSE_PREFIX}${recId}__${periodKey}`;
}

export function getRecurringIncomeId(recId: string, periodKey: string): string {
  return `${RECURRING_INCOME_PREFIX}${recId}__${periodKey}`;
}

export function parseRecurringExpenseId(
  expenseId: string
): { recId: string; periodKey: string } | null {
  if (!expenseId.startsWith(RECURRING_EXPENSE_PREFIX)) return null;
  const parts = expenseId.split('__');
  if (parts.length !== 3 || !parts[1] || !parts[2]) return null;
  return { recId: parts[1], periodKey: parts[2] };
}

export function parseRecurringIncomeId(
  incomeId: string
): { recId: string; periodKey: string } | null {
  if (!incomeId.startsWith(RECURRING_INCOME_PREFIX)) return null;
  const parts = incomeId.split('__');
  if (parts.length !== 3 || !parts[1] || !parts[2]) return null;
  return { recId: parts[1], periodKey: parts[2] };
}

export function isRecurringExpenseEntry(expenseId: string): boolean {
  return expenseId.startsWith(RECURRING_EXPENSE_PREFIX);
}

/**
 * Computes the exact day of month (1..31) for the Nth weekday of a given year/month.
 * `nth`: 1..4 for 1st..4th occurrence, or -1 for the last occurrence in that month.
 */
export function getNthWeekdayDayOfMonth(
  year: number,
  monthZeroBased: number,
  dayOfWeek: number,
  nth: number
): number {
  const daysInMonth = new Date(year, monthZeroBased + 1, 0).getDate();
  if (nth === -1) {
    const lastWeekday = new Date(year, monthZeroBased, daysInMonth).getDay();
    const diff = (lastWeekday - dayOfWeek + 7) % 7;
    return daysInMonth - diff;
  }
  const firstWeekday = new Date(year, monthZeroBased, 1).getDay();
  const offset = (dayOfWeek - firstWeekday + 7) % 7;
  const candidate = 1 + offset + (Math.max(1, Math.min(4, nth)) - 1) * 7;
  return Math.min(candidate, daysInMonth);
}

/**
 * Returns 1-based installment index for `date` if this recurring payment has a finite
 * `totalInstallments`, or `null` if it's outside the installment window (before start or after end).
 * For indefinite subscriptions (`!totalInstallments`), returns `0`.
 */
export function getInstallmentIndexForDate(
  rec: RecurringPayment,
  date: Date
): number | null {
  const total = rec.totalInstallments;
  if (!total || total <= 0) return 0;

  const anchor = rec.startDate ? parseDateKey(rec.startDate) : date;

  if (getRecurringFrequency(rec) === 'weekly') {
    const anchorMonOffset = (anchor.getDay() + 6) % 7;
    const anchorMonday = addDays(anchor, -anchorMonOffset);
    const targetMonOffset = (date.getDay() + 6) % 7;
    const targetMonday = addDays(date, -targetMonOffset);
    const weekDiff = Math.round(diffDays(targetMonday, anchorMonday) / 7);
    if (weekDiff < 0 || weekDiff >= total) return null;
    return weekDiff + 1;
  }

  const monthDiff =
    (date.getFullYear() - anchor.getFullYear()) * 12 +
    (date.getMonth() - anchor.getMonth());
  if (monthDiff < 0 || monthDiff >= total) return null;
  return monthDiff + 1;
}

/** Returns true if this recurring payment is scheduled on the given date (respecting finite installments). */
export function isRecurringDueOnDate(rec: RecurringPayment, date: Date): boolean {
  if (rec.amount <= 0) return false;
  if (getInstallmentIndexForDate(rec, date) === null) return false;

  const freq = getRecurringFrequency(rec);
  if (freq === 'weekly') {
    const targetWeekday = rec.dayOfWeek ?? 1;
    return date.getDay() === targetWeekday;
  }
  if (freq === 'monthly_nth_weekday') {
    const targetDay = getNthWeekdayDayOfMonth(
      date.getFullYear(),
      date.getMonth(),
      rec.dayOfWeek ?? 1,
      rec.nthOfMonth ?? 1
    );
    return date.getDate() === targetDay;
  }
  const daysInMonth = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const clampedTarget = Math.min(rec.dayOfMonth, daysInMonth);
  return date.getDate() === clampedTarget;
}

/** Returns true if all finite installments have already been paid or its end date has passed. */
export function isRecurringInstallmentCompleted(rec: RecurringPayment): boolean {
  const total = rec.totalInstallments;
  if (!total || total <= 0) return false;
  const paidCount =
    getRecurringFrequency(rec) === 'weekly'
      ? (rec.paidDates ?? []).length
      : rec.paidMonths.length;
  return paidCount >= total;
}

/** Compact label for finite installments, e.g. "3/12 taksit" or "Tamamlandı (6/6)". */
export function getRecurringInstallmentBadge(
  rec: RecurringPayment,
  refDate?: Date
): string | null {
  const total = rec.totalInstallments;
  if (!total || total <= 0) return null;
  const paidCount =
    getRecurringFrequency(rec) === 'weekly'
      ? (rec.paidDates ?? []).length
      : rec.paidMonths.length;
  if (paidCount >= total) {
    return `Bitti (${total}/${total})`;
  }
  const unit = getRecurringFrequency(rec) === 'weekly' ? 'hafta' : 'taksit';
  if (refDate) {
    const idx = getInstallmentIndexForDate(rec, refDate);
    if (idx && idx > 0) {
      return `${idx}/${total} ${unit}`;
    }
  }
  return `${paidCount}/${total} ${unit}`;
}

/** Human-readable preview of when a finite installment plan ends (used inside modals). */
export function getInstallmentEndPreviewTR(
  frequency: RecurringFrequency,
  totalInstallments: number,
  startDate: Date
): string {
  if (totalInstallments <= 0) return 'Süresiz devam eder';
  if (frequency === 'weekly') {
    const end = addDays(startDate, (totalInstallments - 1) * 7);
    return `${totalInstallments} hafta · ${end.getDate()} ${MONTHS_TR[end.getMonth()]} ${end.getFullYear()}'de biter`;
  }
  const endMonthDate = new Date(
    startDate.getFullYear(),
    startDate.getMonth() + (totalInstallments - 1),
    1
  );
  return `${totalInstallments} ay · ${MONTHS_TR[endMonthDate.getMonth()]} ${endMonthDate.getFullYear()}'de biter`;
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
  if (getRecurringFrequency(rec) === 'monthly_nth_weekday') {
    const nthDay = getNthWeekdayDayOfMonth(
      y,
      m - 1,
      rec.dayOfWeek ?? 1,
      rec.nthOfMonth ?? 1
    );
    return `${y}-${String(m).padStart(2, '0')}-${String(nthDay).padStart(2, '0')}`;
  }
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
  const freq = getRecurringFrequency(rec);
  if (freq === 'weekly') {
    const dayName = DAYS_FULL_TR[rec.dayOfWeek ?? 1] ?? 'Pazartesi';
    return `Her ${dayName}`;
  }
  if (freq === 'monthly_nth_weekday') {
    const dayName = DAYS_FULL_TR[rec.dayOfWeek ?? 1] ?? 'Pazartesi';
    const nth = rec.nthOfMonth ?? 1;
    const nthLabel = nth === -1 ? 'son' : `${nth}.`;
    return `Her ayın ${nthLabel} ${dayName}`;
  }
  return `Her ayın ${rec.dayOfMonth}. günü`;
}

export function getRecurringMonthlyEstimate(rec: RecurringPayment): number {
  if (getRecurringFrequency(rec) === 'weekly') {
    return rec.amount * 4;
  }
  return rec.amount;
}
