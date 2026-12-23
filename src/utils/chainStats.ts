import type { HabitItem } from '@/types/app';
import { addDays, getTodayDate, toDateKey } from '@/utils/dates';
import { getHabitIntervalDays, isHabitDueOnDate } from '@/utils/habitVisibility';

export interface ChainStats {
  streak: number;
  bestStreak: number;
  score: number;
  consistencyPct: number;
}

interface HabitLookup {
  idSet: Set<string>;
  alwaysDailyCount: number;
  intervalHabits: HabitItem[];
  fallbackCount: number;
}

const habitLookupCache = new WeakMap<HabitItem[], HabitLookup>();

function getHabitLookup(habits: HabitItem[]): HabitLookup {
  let cached = habitLookupCache.get(habits);
  if (cached) return cached;

  const idSet = new Set<string>();
  let alwaysDailyCount = 0;
  const intervalHabits: HabitItem[] = [];
  for (let i = 0; i < habits.length; i += 1) {
    const h = habits[i];
    idSet.add(h.id);
    if ((h.frequency ?? 'daily') === 'daily') {
      if (getHabitIntervalDays(h) > 1) {
        intervalHabits.push(h);
      } else {
        alwaysDailyCount += 1;
      }
    }
  }
  cached = {
    idSet,
    alwaysDailyCount,
    intervalHabits,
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

  // O(done.length) lookup using WeakMap-cached Set & dynamic due interval habits
  const { idSet, alwaysDailyCount, intervalHabits, fallbackCount } = getHabitLookup(habits);
  let validDoneCount = 0;
  for (let i = 0; i < done.length; i += 1) {
    if (idSet.has(done[i])) validDoneCount += 1;
  }

  let dueCount = alwaysDailyCount;
  for (let i = 0; i < intervalHabits.length; i += 1) {
    if (isHabitDueOnDate(intervalHabits[i], dateKey)) {
      dueCount += 1;
    }
  }
  const denominator = dueCount > 0 ? dueCount : fallbackCount;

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
  chainFilter: string = 'all'
): ChainStats {
  if (habits.length === 0) {
    return { streak: 0, bestStreak: 0, score: 0, consistencyPct: 0 };
  }

  const today = getTodayDate();
  const cacheKey = `${toDateKey(today)}|${chainFilter}`;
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

  const result = computeChainStatsUncached(completions, habits, chainFilter, today);
  byKey.set(cacheKey, result);
  return result;
}

function computeChainStatsUncached(
  completions: Record<string, string[]>,
  habits: HabitItem[],
  chainFilter: string,
  today: Date
): ChainStats {

  let streak = 0;
  let offset = 0;
  const todayRatio = getCompletionRatio(toDateKey(today), completions, habits, chainFilter);
  if (todayRatio < 0.5) {
    offset = -1;
  }

  while (offset >= -365) {
    const key = toDateKey(addDays(today, offset));
    if (getCompletionRatio(key, completions, habits, chainFilter) >= 0.5) {
      streak += 1;
      offset -= 1;
    } else {
      break;
    }
  }

  let sum30 = 0;
  let bestStreak = 0;
  let running = 0;
  for (let i = -90; i <= 0; i += 1) {
    const r = getCompletionRatio(toDateKey(addDays(today, i)), completions, habits, chainFilter);
    if (i >= -29) {
      sum30 += r;
    }
    if (r >= 0.5) {
      running += 1;
      if (running > bestStreak) bestStreak = running;
    } else {
      running = 0;
    }
  }

  const consistency = sum30 / 30;
  const streakBonus = Math.min(streak / 21, 1) * 20;
  const score = Math.min(100, Math.round(consistency * 80 + streakBonus));

  return {
    streak,
    bestStreak,
    score,
    consistencyPct: Math.round(consistency * 100),
  };
}
