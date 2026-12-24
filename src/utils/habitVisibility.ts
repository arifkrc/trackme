import type { HabitFrequency, HabitItem } from '@/types/app';
import { addDays, diffDays, getTodayDate, parseDateKey, toDateKey } from '@/utils/dates';

export function getHabitFrequency(habit: HabitItem): HabitFrequency {
  return habit.frequency ?? 'daily';
}

/**
 * Returns the repeat interval in days (1..365) for a daily habit/routine.
 * Weekly and monthly habits always return 1 (they use period-based completion).
 */
export function getHabitIntervalDays(habit: HabitItem): number {
  if (getHabitFrequency(habit) !== 'daily') return 1;
  const raw = Math.round(Number(habit.intervalDays) || 1);
  return Math.max(1, Math.min(365, raw));
}

export function getFrequencyLabelTR(freq: HabitFrequency): string {
  if (freq === 'weekly') return 'Haftalık';
  if (freq === 'monthly') return 'Aylık';
  return 'Günlük';
}

export function getIntervalLabelTR(intervalDays: number): string {
  return intervalDays > 1 ? `${intervalDays} günde bir` : 'Her gün';
}

/**
 * Checks whether a habit/routine is scheduled on `dateKey`.
 * - Never schedules on past dates strictly before `habit.createdAt`.
 * - For daily interval habits (`intervalDays > 1`), checks exact N-day cadence from `startDate`.
 */
export function isHabitDueOnDate(habit: HabitItem, dateKey: string): boolean {
  if (habit.createdAt && dateKey < habit.createdAt) {
    return false;
  }
  const interval = getHabitIntervalDays(habit);
  if (interval <= 1) return true;
  const anchor = habit.startDate
    ? parseDateKey(habit.startDate)
    : habit.createdAt
    ? parseDateKey(habit.createdAt)
    : getTodayDate();
  const delta = diffDays(parseDateKey(dateKey), anchor);
  return delta >= 0 && delta % interval === 0;
}

/**
 * Checks whether a habit/routine was completed within the period containing `dateKey`.
 * - daily: only checks `dateKey`
 * - weekly: checks Monday..Sunday containing `dateKey`
 * - monthly: checks 1st..last day of month containing `dateKey`
 * Returns the dateKey on which it was completed, or null if not yet completed in that period.
 */
export function findCompletedDateInPeriod(
  habit: HabitItem,
  dateKey: string,
  completions: Record<string, string[]>
): string | null {
  const freq = getHabitFrequency(habit);

  if (freq === 'daily') {
    return completions[dateKey]?.includes(habit.id) ? dateKey : null;
  }

  const targetDate = parseDateKey(dateKey);

  if (freq === 'weekly') {
    const monOffset = (targetDate.getDay() + 6) % 7;
    const monday = addDays(targetDate, -monOffset);
    for (let i = 0; i < 7; i += 1) {
      const k = toDateKey(addDays(monday, i));
      if (completions[k]?.includes(habit.id)) {
        return k;
      }
    }
    return null;
  }

  // monthly
  const y = targetDate.getFullYear();
  const m = targetDate.getMonth();
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const ymPrefix = `${y}-${String(m + 1).padStart(2, '0')}-`;
  for (let d = 1; d <= daysInMonth; d += 1) {
    const k = `${ymPrefix}${String(d).padStart(2, '0')}`;
    if (completions[k]?.includes(habit.id)) {
      return k;
    }
  }
  return null;
}

export interface DayHabitLists {
  todoHabits: HabitItem[];
  doneHabits: HabitItem[];
}

/**
 * Splits habits into Yapılacaklar and Yapılanlar for a specific `dateKey`:
 * - Daily habits (interval 1) appear on every day.
 * - Daily interval habits (every N days, 2..365) appear ONLY on their scheduled dates
 *   (or on a date where explicitly completed).
 * - Weekly / Monthly habits appear in Yapılacaklar until completed in that week/month.
 * - Once completed on `completedKey`, they appear in Yapılanlar ONLY on `completedKey`.
 */
export function getHabitsForDate(
  dateKey: string,
  habits: HabitItem[],
  completions: Record<string, string[]>
): DayHabitLists {
  const todoHabits: HabitItem[] = [];
  const doneHabits: HabitItem[] = [];

  for (const habit of habits) {
    const completedOn = findCompletedDateInPeriod(habit, dateKey, completions);
    if (completedOn === dateKey) {
      doneHabits.push(habit);
    } else if (completedOn === null && isHabitDueOnDate(habit, dateKey)) {
      todoHabits.push(habit);
    }
  }

  return { todoHabits, doneHabits };
}
