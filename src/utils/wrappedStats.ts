import {
  getCategoryById,
  type AppPersistedState,
  type CurrencyCode,
  type ExpenseCategory,
  type ExpenseCategoryId,
  type GoalArchiveEntry,
  type GoalPeriod,
} from '@/types/app';
import { getCompletionRatio } from '@/utils/chainStats';
import {
  addDays,
  formatCurrency,
  getTodayDate,
  getWeekOfYear,
  MONTHS_TR,
  parseDateKey,
  toDateKey,
} from '@/utils/dates';

const WEEKDAYS_FULL_TR = [
  'Pazar',
  'Pazartesi',
  'Salı',
  'Çarşamba',
  'Perşembe',
  'Cuma',
  'Cumartesi',
] as const;

export interface WrappedCategoryStat {
  category: ExpenseCategory;
  total: number;
  pct: number;
}

export interface WrappedReport {
  period: GoalPeriod;
  periodTitle: string;
  totalDaysEvaluated: number;
  completedDays: number;
  frozenDays: number;
  brokenDays: number;
  longestStreak: number;
  avgScore: number;
  bestWeekdayLabel: string;
  bestWeekdayPct: number;
  topHabitTitle: string;
  topHabitCount: number;
  totalIncome: number;
  totalExpense: number;
  netSavings: number;
  savingsRatePct: number;
  totalKumbaraSaved: number;
  totalKumbaraTarget: number;
  completedKumbaraCount: number;
  totalKumbaraCount: number;
  topCategories: WrappedCategoryStat[];
  archivedGoals: GoalArchiveEntry[];
}

export function computeWrappedReport(
  period: GoalPeriod,
  state: AppPersistedState
): WrappedReport {
  const today = getTodayDate();
  let startDate: Date;
  let periodTitle: string;

  if (period === 'weekly') {
    const monOffset = (today.getDay() + 6) % 7;
    startDate = addDays(today, -monOffset);
    const weekNum = getWeekOfYear(today);
    periodTitle = `${MONTHS_TR[today.getMonth()]} · ${weekNum}. Hafta`;
  } else if (period === 'monthly') {
    startDate = new Date(today.getFullYear(), today.getMonth(), 1);
    periodTitle = `${MONTHS_TR[today.getMonth()]} ${today.getFullYear()}`;
  } else {
    startDate = new Date(today.getFullYear(), 0, 1);
    periodTitle = `${today.getFullYear()} Yılı Özeti`;
  }

  let totalDaysEvaluated = 0;
  let completedDays = 0;
  let frozenDays = 0;
  let brokenDays = 0;
  let sumRatio = 0;
  let longestStreak = 0;
  let runningStreak = 0;
  const freezeSet = new Set(state.freezeDates ?? []);
  const installedAt = state.installedAt;

  const weekdaySums = new Array<number>(7).fill(0);
  const weekdayCounts = new Array<number>(7).fill(0);
  const habitCounts = new Map<string, number>();

  for (
    let cursor = new Date(startDate.getTime());
    cursor <= today;
    cursor = addDays(cursor, 1)
  ) {
    const key = toDateKey(cursor);
    const ratio = getCompletionRatio(key, state.completions, state.habits, 'all');
    const isPreInstall = Boolean(installedAt && key < installedAt && ratio === 0);
    if (isPreInstall) continue;

    const isFrozen = freezeSet.has(key);
    totalDaysEvaluated += 1;
    if (!isFrozen) {
      sumRatio += ratio;
      const wd = cursor.getDay();
      weekdaySums[wd] += ratio;
      weekdayCounts[wd] += 1;
    }

    if (ratio >= 0.75) {
      completedDays += 1;
      runningStreak += 1;
      if (runningStreak > longestStreak) longestStreak = runningStreak;
    } else if (isFrozen) {
      frozenDays += 1;
      // Frozen/Mola day preserves streak without counting as broken
    } else {
      runningStreak = 0;
      if (ratio === 0 && key !== toDateKey(today)) {
        brokenDays += 1;
      }
    }

    const doneIds = state.completions[key] ?? [];
    doneIds.forEach((id) => {
      habitCounts.set(id, (habitCounts.get(id) ?? 0) + 1);
    });
  }

  let bestWdIdx = 1;
  let bestWdAvg = -1;
  for (let i = 0; i < 7; i += 1) {
    if (weekdayCounts[i] > 0) {
      const avg = weekdaySums[i] / weekdayCounts[i];
      if (avg > bestWdAvg) {
        bestWdAvg = avg;
        bestWdIdx = i;
      }
    }
  }

  let topHabitTitle = 'Henüz veri yok';
  let topHabitCount = 0;
  state.habits.forEach((h) => {
    const c = habitCounts.get(h.id) ?? 0;
    if (c > topHabitCount) {
      topHabitCount = c;
      topHabitTitle = h.title;
    }
  });

  const avgRatio = totalDaysEvaluated > 0 ? sumRatio / totalDaysEvaluated : 0;
  const avgScore = Math.min(100, Math.round(avgRatio * 100));

  // Finance summary scoped to the same period
  const startMs = startDate.getTime();
  const todayMs = today.getTime();

  const periodIncomes = state.incomes.filter((i) => {
    const ms = parseDateKey(i.date).getTime();
    return ms >= startMs && ms <= todayMs;
  });
  const periodExpenses = state.expenses.filter((e) => {
    const ms = parseDateKey(e.date).getTime();
    return ms >= startMs && ms <= todayMs;
  });

  const totalIncome =
    period === 'weekly'
      ? state.incomes.reduce((s, i) => s + i.amount, 0)
      : periodIncomes.reduce((s, i) => s + i.amount, 0);
  const totalExpense = periodExpenses.reduce((s, e) => s + e.amount, 0);
  const netSavings = totalIncome - totalExpense;
  const savingsRatePct =
    totalIncome > 0
      ? Math.max(0, Math.min(100, Math.round((netSavings / totalIncome) * 100)))
      : 0;

  const catTotals = new Map<ExpenseCategoryId, number>();
  periodExpenses.forEach((e) => {
    catTotals.set(e.category, (catTotals.get(e.category) ?? 0) + e.amount);
  });

  const topCategories: WrappedCategoryStat[] = Array.from(catTotals.entries())
    .map(([id, total]) => ({
      category: getCategoryById(id, state.expenseCategories),
      total,
      pct: totalExpense > 0 ? Math.round((total / totalExpense) * 100) : 0,
    }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 3);

  const archivedGoals = (state.goalHistory ?? []).filter((g) => g.period === period);
  const savingsList = state.savingsGoals ?? [];
  const totalKumbaraSaved = savingsList.reduce((s, g) => s + g.saved, 0);
  const totalKumbaraTarget = savingsList.reduce((s, g) => s + g.target, 0);
  const completedKumbaraCount = savingsList.filter(
    (g) => g.target > 0 && g.saved >= g.target
  ).length;

  return {
    period,
    periodTitle,
    totalDaysEvaluated,
    completedDays,
    frozenDays,
    brokenDays,
    longestStreak,
    avgScore,
    bestWeekdayLabel: bestWdAvg >= 0 ? WEEKDAYS_FULL_TR[bestWdIdx] : '—',
    bestWeekdayPct: bestWdAvg >= 0 ? Math.round(bestWdAvg * 100) : 0,
    topHabitTitle,
    topHabitCount,
    totalIncome,
    totalExpense,
    netSavings,
    savingsRatePct,
    totalKumbaraSaved,
    totalKumbaraTarget,
    completedKumbaraCount,
    totalKumbaraCount: savingsList.length,
    topCategories,
    archivedGoals,
  };
}

export function buildWrappedShareText(
  report: WrappedReport,
  userName: string,
  currency: CurrencyCode = 'TRY'
): string {
  return [
    `MeTracker Wrapped · ${report.periodTitle} (${userName})`,
    `Zincir Skoru: ${report.avgScore}/100 · Tamamlanan: ${report.completedDays} gün · En Uzun Seri: ${report.longestStreak} gün`,
    `En Güçlü Gün: ${report.bestWeekdayLabel} (%${report.bestWeekdayPct})`,
    `En İstikrarlı Alışkanlık: ${report.topHabitTitle} (${report.topHabitCount} kez)`,
    `Finans: Gider ${formatCurrency(report.totalExpense, currency)} · Tasarruf Oranı %${report.savingsRatePct}`,
  ].join('\n');
}
