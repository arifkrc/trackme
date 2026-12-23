import type { HabitFrequency, HabitItem } from '@/types/app';
import { addDays, parseDateKey, toDateKey } from '@/utils/dates';

export function getHabitFrequency(habit: HabitItem): HabitFrequency {
  return habit.frequency ?? 'daily';
}

export function getFrequencyLabelTR(freq: HabitFrequency): string {
  if (freq === 'weekly') return 'Haftalık';
  if (freq === 'monthly') return 'Aylık';
  return 'Günlük';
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
 * - Daily habits appear on every day (either in Yapılacaklar or Yapılanlar).
 * - Weekly / Monthly habits appear in Yapılacaklar until completed in that week/month.
 * - Once completed on `completedKey`, they appear in Yapılanlar ONLY on `completedKey`
 *   (and automatically show up on that day's chain & calendar!).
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
    } else if (completedOn === null) {
      todoHabits.push(habit);
    }
    // If completed on a different day within the same week/month, omit from Yapılacaklar
  }

  return { todoHabits, doneHabits };
}
