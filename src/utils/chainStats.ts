import type { HabitItem } from '@/types/app';
import { addDays, getTodayDate, toDateKey } from '@/utils/dates';
import { isHabitDueOnDate } from '@/utils/habitVisibility';

export interface ChainStats {
  streak: number;
  bestStreak: number;
  score: number;
  consistencyPct: number;
}

interface HabitLookup {
  idSet: Set<string>;
  dailyHabits: HabitItem[];
  fallbackCount: number;
}

const habitLookupCache = new WeakMap<HabitItem[], HabitLookup>();

function getHabitLookup(habits: HabitItem[]): HabitLookup {
  let cached = habitLookupCache.get(habits);
  if (cached) return cached;

  const idSet = new Set<string>();
  const dailyHabits: HabitItem[] = [];
  for (let i = 0; i < habits.length; i += 1) {
    const h = habits[i];
    idSet.add(h.id);
    if ((h.frequency ?? 'daily') === 'daily') {
      dailyHabits.push(h);
    }
  }
  cached = {
    idSet,
    dailyHabits,
    fallbackCount: habits.length,
  };
  habitLookupCache.set(habits, cached);
  return cached;
}

export function getCompletionRatio(
  dateKey: string,
  completions: Record<string, string[]>,
  habits: HabitItem[],
  chainFilter: string = 'all'
): number {
  const done = completions[dateKey];
  if (!done || done.length === 0) return 0;
  if (chainFilter !== 'all') {
    return done.includes(chainFilter) ? 1 : 0;
  }
  if (habits.length === 0) return 0;

  // O(done.length) lookup using WeakMap-cached Set & dynamic due habits (respecting createdAt + intervalDays)
  const { idSet, dailyHabits, fallbackCount } = getHabitLookup(habits);
  let validDoneCount = 0;
  for (let i = 0; i < done.length; i += 1) {
    if (idSet.has(done[i])) validDoneCount += 1;
  }

  let dueCount = 0;
  for (let i = 0; i < dailyHabits.length; i += 1) {
    if (isHabitDueOnDate(dailyHabits[i], dateKey)) {
      dueCount += 1;
    }
  }
  const denominator = dueCount > 0 ? dueCount : Math.max(validDoneCount, fallbackCount);

  return Math.min(1, validDoneCount / denominator);
}

// Shared result cache keyed by (completions, habits) identity + today + filter, so Zincir & Profil
// (and repeated renders) reuse one 90-day scan instead of recomputing ~450 date keys each time.
const statsCache = new WeakMap<
  Record<string, string[]>,
  WeakMap<HabitItem[], Map<string, ChainStats>>
>();

export function computeChainStats(
  completions: Record<string, string[]>,
  habits: HabitItem[],
  chainFilter: string = 'all',
  installedAt?: string,
  freezeDates?: string[]
): ChainStats {
  if (habits.length === 0) {
    return { streak: 0, bestStreak: 0, score: 0, consistencyPct: 0 };
  }

  const today = getTodayDate();
  const freezeSig = freezeDates && freezeDates.length > 0 ? freezeDates.join(',') : '';
  const cacheKey = `${toDateKey(today)}|${chainFilter}|${installedAt ?? ''}|${freezeSig}`;
  let byHabits = statsCache.get(completions);
  if (!byHabits) {
    byHabits = new WeakMap();
    statsCache.set(completions, byHabits);
  }
  let byKey = byHabits.get(habits);
  if (!byKey) {
    byKey = new Map();
    byHabits.set(habits, byKey);
  }
  const cached = byKey.get(cacheKey);
  if (cached) return cached;

  const result = computeChainStatsUncached(
    completions,
    habits,
    chainFilter,
    today,
    installedAt,
    freezeDates
  );
  byKey.set(cacheKey, result);
  return result;
}

function computeChainStatsUncached(
  completions: Record<string, string[]>,
  habits: HabitItem[],
  chainFilter: string,
  today: Date,
  installedAt?: string,
  freezeDates?: string[]
): ChainStats {
  const freezeSet = new Set(freezeDates ?? []);

  let streak = 0;
  let offset = 0;
  const todayKey = toDateKey(today);
  const todayRatio = getCompletionRatio(todayKey, completions, habits, chainFilter);
  if (todayRatio < 0.5 && !freezeSet.has(todayKey)) {
    offset = -1;
  }

  while (offset >= -365) {
    const key = toDateKey(addDays(today, offset));
    const ratio = getCompletionRatio(key, completions, habits, chainFilter);
    if (ratio >= 0.5) {
      streak += 1;
      offset -= 1;
    } else if (freezeSet.has(key)) {
      // Frozen / Mola day preserves the chain without inflating streak count
      offset -= 1;
    } else {
      break;
    }
  }

  let sum30 = 0;
  let activeDays30 = 0;
  let bestStreak = 0;
  let running = 0;
  for (let i = -90; i <= 0; i += 1) {
    const key = toDateKey(addDays(today, i));
    const r = getCompletionRatio(key, completions, habits, chainFilter);
    const isFrozen = freezeSet.has(key);
    if (i >= -29) {
      const isBeforeInstall = Boolean(installedAt && key < installedAt && r === 0);
      if (!isBeforeInstall && !(isFrozen && r < 0.5)) {
        sum30 += r;
        activeDays30 += 1;
      }
    }
    if (r >= 0.5) {
      running += 1;
      if (running > bestStreak) bestStreak = running;
    } else if (!isFrozen) {
      running = 0;
    }
  }

  const consistency = activeDays30 > 0 ? sum30 / activeDays30 : 0;
  const streakBonus = Math.min(streak / 21, 1) * 20;
  const score = Math.min(100, Math.round(consistency * 80 + streakBonus));

  return {
    streak,
    bestStreak,
    score,
    consistencyPct: Math.round(consistency * 100),
  };
}
