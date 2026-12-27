import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';

import { AppText as Text } from '@/components/AppText';
import { SoftSegmentedControl } from '@/components/SoftSegmentedControl';
import { SoftSheetModal } from '@/components/SoftSheetModal';
import { useAppSelector } from '@/store/AppContext';
import { FONTS } from '@/theme/typography';
import type { GoalPeriod } from '@/types/app';
import { getCompletionRatio } from '@/utils/chainStats';
import { addDays, formatDayMonthTR, parseDateKey, toDateKey } from '@/utils/dates';
import { getHabitFrequency, isHabitDueOnDate } from '@/utils/habitVisibility';
import { computeWrappedReport } from '@/utils/wrappedStats';

const PERIOD_OPTIONS = [
  { id: 'weekly' as const, label: 'Bu Hafta' },
  { id: 'monthly' as const, label: 'Bu Ay' },
  { id: 'yearly' as const, label: 'Bu Yıl' },
];

interface ChainReportModalProps {
  visible: boolean;
  onClose: () => void;
}

const ChainReportContent = React.memo(function ChainReportContent({
  onClose,
}: {
  onClose: () => void;
}) {
  const state = useAppSelector((s) => s.state);
  const palette = useAppSelector((s) => s.palette);
  const todayKey = useAppSelector((s) => s.todayKey);

  const [period, setPeriod] = useState<GoalPeriod>('monthly');
  const [habitsExpanded, setHabitsExpanded] = useState(false);
  const [archiveExpanded, setArchiveExpanded] = useState(false);

  const today = useMemo(() => parseDateKey(todayKey), [todayKey]);

  const fadeColors = useMemo<readonly [string, string, string]>(
    () =>
      palette.mode === 'dark'
        ? ['rgba(24, 28, 36, 0.06)', 'rgba(24, 28, 36, 0.86)', '#181C24']
        : ['rgba(255, 255, 255, 0.06)', 'rgba(255, 255, 255, 0.88)', '#FFFFFF'],
    [palette.mode]
  );

  const report = useMemo(() => computeWrappedReport(period, state), [period, state]);

  // Compact 35-day activity heatmap (5 rows x 7 cols)
  const heatmapDays = useMemo(() => {
    const freezeSet = new Set(state.freezeDates ?? []);
    const installedAt = state.installedAt;
    const cells: {
      key: string;
      status: 'done' | 'partial' | 'frozen' | 'missed' | 'pre';
    }[] = [];
    for (let i = 34; i >= 0; i -= 1) {
      const d = addDays(today, -i);
      const k = toDateKey(d);
      const r = getCompletionRatio(k, state.completions, state.habits, 'all');
      const isPre = Boolean(installedAt && k < installedAt && r === 0);
      let status: 'done' | 'partial' | 'frozen' | 'missed' | 'pre';
      if (isPre) status = 'pre';
      else if (r >= 0.75) status = 'done';
      else if (freezeSet.has(k)) status = 'frozen';
      else if (r > 0) status = 'partial';
      else status = k === todayKey ? 'pre' : 'missed';
      cells.push({ key: k, status });
    }
    return cells;
  }, [today, todayKey, state.completions, state.habits, state.freezeDates, state.installedAt]);

  // Per-habit completion count in the selected period
  const habitLeaderboard = useMemo(() => {
    let startDate: Date;
    if (period === 'weekly') {
      const monOffset = (today.getDay() + 6) % 7;
      startDate = addDays(today, -monOffset);
    } else if (period === 'monthly') {
      startDate = new Date(today.getFullYear(), today.getMonth(), 1);
    } else {
      startDate = new Date(today.getFullYear(), 0, 1);
    }
    const startKey = toDateKey(startDate);
    const counts = new Map<string, number>();
    for (const [dKey, ids] of Object.entries(state.completions)) {
      if (dKey < startKey || dKey > todayKey) continue;
      for (const id of ids) {
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
    }
    const periodDateKeys: string[] = [];
    for (
      let cursor = new Date(startDate.getTime());
      cursor <= today;
      cursor = addDays(cursor, 1)
    ) {
      const k = toDateKey(cursor);
      if (state.installedAt && k < state.installedAt) continue;
      periodDateKeys.push(k);
    }

    return state.habits
      .map((h) => {
        const count = counts.get(h.id) ?? 0;
        const freq = getHabitFrequency(h);
        let dueDenom = 0;
        if (freq === 'weekly') {
          const weeks = new Set<string>();
          for (const k of periodDateKeys) {
            if (h.createdAt && k < h.createdAt) continue;
            const d = parseDateKey(k);
            const mon = addDays(d, -((d.getDay() + 6) % 7));
            weeks.add(toDateKey(mon));
          }
          dueDenom = weeks.size;
        } else if (freq === 'monthly') {
          const months = new Set<string>();
          for (const k of periodDateKeys) {
            if (h.createdAt && k < h.createdAt) continue;
            months.add(k.slice(0, 7));
          }
          dueDenom = months.size;
        } else {
          for (const k of periodDateKeys) {
            if (isHabitDueOnDate(h, k)) dueDenom += 1;
          }
        }
        const denom = Math.max(1, dueDenom);
        const pct = Math.min(100, Math.round((count / denom) * 100));
        return { habit: h, count, pct };
      })
      .sort((a, b) => b.count - a.count);
  }, [period, today, todayKey, state.completions, state.habits, state.installedAt]);

  const habitsExpandable = habitLeaderboard.length > 4;
  const displayedHabits =
    habitsExpandable && !habitsExpanded
      ? habitLeaderboard.slice(0, 4)
      : habitLeaderboard;
  const peekHabit = habitsExpandable && !habitsExpanded ? habitLeaderboard[4] : null;

  const archiveExpandable = report.archivedGoals.length > 3;
  const displayedArchive =
    archiveExpandable && !archiveExpanded
      ? report.archivedGoals.slice(0, 3)
      : report.archivedGoals;
  const peekArchive =
    archiveExpandable && !archiveExpanded ? report.archivedGoals[3] : null;

  return (
    <View style={styles.root}>
      {/* Header */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: palette.ink }]}>Zincir Raporu</Text>
          <Text style={[styles.subtitle, { color: palette.muted }]}>
            {report.periodTitle}
          </Text>
        </View>
        <Pressable
          onPress={onClose}
          style={[styles.closeBtn, { backgroundColor: palette.surfaceSoft }]}
        >
          <Ionicons name="close" size={18} color={palette.muted} />
        </Pressable>
      </View>

      <SoftSegmentedControl
        options={PERIOD_OPTIONS}
        value={period}
        onChange={(next) => {
          setPeriod(next);
          setHabitsExpanded(false);
          setArchiveExpanded(false);
        }}
        fontSize={12}
        style={{ marginBottom: 14 }}
      />

      {/* 2x2 KPI Grid */}
      <View style={styles.kpiGrid}>
        <View
          style={[
            styles.kpiCard,
            { backgroundColor: palette.surfaceTint, borderColor: palette.borderSoft },
          ]}
        >
          <Text style={[styles.kpiLabel, { color: palette.muted }]}>Ortalama Skor</Text>
          <Text style={[styles.kpiVal, { color: palette.blue }]}>
            {report.avgScore}
            <Text style={[styles.kpiUnit, { color: palette.mutedLight }]}>/100</Text>
          </Text>
        </View>
        <View
          style={[
            styles.kpiCard,
            { backgroundColor: palette.surfaceTint, borderColor: palette.borderSoft },
          ]}
        >
          <Text style={[styles.kpiLabel, { color: palette.muted }]}>Tamamlanan Gün</Text>
          <Text style={[styles.kpiVal, { color: palette.emerald }]}>
            {report.completedDays}
            <Text style={[styles.kpiUnit, { color: palette.mutedLight }]}>
              /{report.totalDaysEvaluated}
            </Text>
          </Text>
        </View>
        <View
          style={[
            styles.kpiCard,
            { backgroundColor: palette.surfaceTint, borderColor: palette.borderSoft },
          ]}
        >
          <Text style={[styles.kpiLabel, { color: palette.muted }]}>En Uzun Seri</Text>
          <Text style={[styles.kpiVal, { color: palette.ink }]}>
            {report.longestStreak} gün
          </Text>
        </View>
        <View
          style={[
            styles.kpiCard,
            { backgroundColor: palette.surfaceTint, borderColor: palette.borderSoft },
          ]}
        >
          <Text style={[styles.kpiLabel, { color: palette.muted }]}>Mola / Kopan</Text>
          <Text style={[styles.kpiVal, { color: palette.ink }]}>
            <Text style={{ color: '#0891B2' }}>❄ {report.frozenDays}</Text>
            <Text style={{ color: palette.mutedLight }}> · </Text>
            <Text style={{ color: palette.rose }}>{report.brokenDays}</Text>
          </Text>
        </View>
      </View>

      {/* 35-Day Activity Intensity Heatmap */}
      <View
        style={[
          styles.sectionBox,
          { backgroundColor: palette.surfaceTint, borderColor: palette.borderSoft },
        ]}
      >
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: palette.ink }]}>
            Son 35 Gün Ritmi
          </Text>
          <Text style={[styles.hintText, { color: palette.muted }]}>
            En güçlü: {report.bestWeekdayLabel} (%{report.bestWeekdayPct})
          </Text>
        </View>
        <View style={styles.heatmapGrid}>
          {heatmapDays.map((cell) => {
            const bg =
              cell.status === 'done'
                ? palette.emerald
                : cell.status === 'frozen'
                ? '#06B6D4'
                : cell.status === 'partial'
                ? palette.blue
                : cell.status === 'missed'
                ? palette.roseSoft
                : palette.borderSoft;
            return (
              <View
                key={cell.key}
                style={[styles.heatCell, { backgroundColor: bg }]}
              />
            );
          })}
        </View>
        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: palette.emerald }]} />
            <Text style={[styles.legendText, { color: palette.muted }]}>Tamam</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: palette.blue }]} />
            <Text style={[styles.legendText, { color: palette.muted }]}>Kısmi</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#06B6D4' }]} />
            <Text style={[styles.legendText, { color: palette.muted }]}>Mola</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: palette.roseSoft }]} />
            <Text style={[styles.legendText, { color: palette.muted }]}>Kopan</Text>
          </View>
        </View>
      </View>

      {/* Habit Consistency Breakdown with Fadeout */}
      <View
        style={[
          styles.sectionBox,
          { backgroundColor: palette.surfaceTint, borderColor: palette.borderSoft },
        ]}
      >
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: palette.ink }]}>
            Alışkanlık Performansı ({habitLeaderboard.length})
          </Text>
          {habitsExpandable && (
            <Pressable onPress={() => setHabitsExpanded((v) => !v)} hitSlop={8}>
              <Text style={[styles.toggleLink, { color: palette.blue }]}>
                {habitsExpanded ? 'Daralt' : 'Tümü'}
              </Text>
            </Pressable>
          )}
        </View>

        {habitLeaderboard.length === 0 ? (
          <Text style={[styles.emptyText, { color: palette.muted }]}>
            Henüz aktif alışkanlık bulunmuyor.
          </Text>
        ) : (
          <View style={{ gap: 7 }}>
            {displayedHabits.map(({ habit, count, pct }) => (
              <View
                key={habit.id}
                style={[
                  styles.habitRow,
                  { backgroundColor: palette.surface, borderColor: palette.borderSoft },
                ]}
              >
                <View style={styles.habitTop}>
                  <Text
                    numberOfLines={1}
                    style={[styles.habitName, { color: palette.ink }]}
                  >
                    {habit.title}
                  </Text>
                  <Text style={[styles.habitStat, { color: palette.blue }]}>
                    {count} kez · %{pct}
                  </Text>
                </View>
                <View
                  style={[styles.barTrack, { backgroundColor: palette.surfaceSoft }]}
                >
                  <View
                    style={[
                      styles.barFill,
                      {
                        width: `${Math.max(4, pct)}%`,
                        backgroundColor: pct >= 75 ? palette.emerald : palette.blue,
                      },
                    ]}
                  />
                </View>
              </View>
            ))}

            {peekHabit && (
              <Pressable
                onPress={() => setHabitsExpanded(true)}
                style={styles.peekWrap}
              >
                <View
                  pointerEvents="none"
                  style={[
                    styles.habitRow,
                    { backgroundColor: palette.surface, borderColor: palette.borderSoft },
                  ]}
                >
                  <View style={styles.habitTop}>
                    <Text numberOfLines={1} style={[styles.habitName, { color: palette.ink }]}>
                      {peekHabit.habit.title}
                    </Text>
                    <Text style={[styles.habitStat, { color: palette.muted }]}>
                      {peekHabit.count} kez
                    </Text>
                  </View>
                </View>
                <LinearGradient
                  pointerEvents="none"
                  colors={fadeColors}
                  locations={[0, 0.55, 1]}
                  style={styles.peekFade}
                />
                <View
                  style={[
                    styles.peekPill,
                    { backgroundColor: palette.blueSoft, borderColor: palette.border },
                  ]}
                >
                  <Text style={[styles.peekPillText, { color: palette.blue }]}>
                    +{habitLeaderboard.length - 4} alışkanlık daha
                  </Text>
                  <Ionicons name="chevron-down" size={12} color={palette.blue} />
                </View>
              </Pressable>
            )}
          </View>
        )}
      </View>

      {/* Archived Goals */}
      {report.archivedGoals.length > 0 && (
        <View
          style={[
            styles.sectionBox,
            { backgroundColor: palette.surfaceTint, borderColor: palette.borderSoft },
          ]}
        >
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: palette.ink }]}>
              Hedef Arşivi ({report.archivedGoals.length})
            </Text>
            {archiveExpandable && (
              <Pressable onPress={() => setArchiveExpanded((v) => !v)} hitSlop={8}>
                <Text style={[styles.toggleLink, { color: palette.blue }]}>
                  {archiveExpanded ? 'Daralt' : 'Tümü'}
                </Text>
              </Pressable>
            )}
          </View>

          <View style={{ gap: 7 }}>
            {displayedArchive.map((g) => (
              <View
                key={g.id}
                style={[
                  styles.archRow,
                  { backgroundColor: palette.surface, borderColor: palette.borderSoft },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={[styles.habitName, { color: palette.ink }]}>
                    {g.title}
                  </Text>
                  <Text style={[styles.hintText, { color: palette.muted }]}>
                    {g.achieved}/{g.target} {g.unit}
                  </Text>
                </View>
                <Text style={[styles.hintText, { color: palette.mutedLight }]}>
                  {formatDayMonthTR(parseDateKey(g.archivedAt))}
                </Text>
              </View>
            ))}

            {peekArchive && (
              <Pressable
                onPress={() => setArchiveExpanded(true)}
                style={styles.peekWrap}
              >
                <View
                  pointerEvents="none"
                  style={[
                    styles.archRow,
                    { backgroundColor: palette.surface, borderColor: palette.borderSoft },
                  ]}
                >
                  <Text numberOfLines={1} style={[styles.habitName, { color: palette.ink }]}>
                    {peekArchive.title}
                  </Text>
                </View>
                <LinearGradient
                  pointerEvents="none"
                  colors={fadeColors}
                  locations={[0, 0.55, 1]}
                  style={styles.peekFade}
                />
                <View
                  style={[
                    styles.peekPill,
                    { backgroundColor: palette.blueSoft, borderColor: palette.border },
                  ]}
                >
                  <Text style={[styles.peekPillText, { color: palette.blue }]}>
                    +{report.archivedGoals.length - 3} hedef daha
                  </Text>
                  <Ionicons name="chevron-down" size={12} color={palette.blue} />
                </View>
              </Pressable>
            )}
          </View>
        </View>
      )}
    </View>
  );
});

export const ChainReportModal = React.memo(function ChainReportModal({
  visible,
  onClose,
}: ChainReportModalProps) {
  return (
    <SoftSheetModal visible={visible} onClose={onClose}>
      <ChainReportContent onClose={onClose} />
    </SoftSheetModal>
  );
});

const styles = StyleSheet.create({
  root: {
    paddingBottom: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  title: {
    fontSize: 18,
    fontFamily: FONTS.pageTitle,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 12,
    fontFamily: FONTS.bodyMedium,
    marginTop: 2,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  kpiCard: {
    width: '48.6%',
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 10,
  },
  kpiLabel: {
    fontSize: 11,
    fontFamily: FONTS.bodyMedium,
  },
  kpiVal: {
    fontSize: 17,
    fontFamily: FONTS.displayBold,
    fontVariant: ['tabular-nums'],
    marginTop: 3,
  },
  kpiUnit: {
    fontSize: 12,
    fontFamily: FONTS.bodyMedium,
  },
  sectionBox: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
    marginBottom: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 9,
  },
  sectionTitle: {
    fontSize: 14,
    fontFamily: FONTS.bodyBold,
  },
  hintText: {
    fontSize: 11,
    fontFamily: FONTS.bodyRegular,
  },
  toggleLink: {
    fontSize: 12,
    fontFamily: FONTS.bodySemiBold,
  },
  heatmapGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    justifyContent: 'space-between',
  },
  heatCell: {
    width: '12.2%',
    aspectRatio: 1.55,
    borderRadius: 5,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 9,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  legendText: {
    fontSize: 10.5,
    fontFamily: FONTS.bodyRegular,
  },
  emptyText: {
    fontSize: 12,
    fontFamily: FONTS.bodyRegular,
    textAlign: 'center',
    paddingVertical: 12,
  },
  habitRow: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 6,
  },
  habitTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  habitName: {
    flex: 1,
    fontSize: 12.5,
    fontFamily: FONTS.bodyMedium,
  },
  habitStat: {
    fontSize: 11.5,
    fontFamily: FONTS.bodySemiBold,
    fontVariant: ['tabular-nums'],
  },
  barTrack: {
    height: 5,
    borderRadius: 99,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 99,
  },
  archRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  peekWrap: {
    position: 'relative',
    maxHeight: 48,
    overflow: 'hidden',
    borderRadius: 12,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  peekFade: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
  },
  peekPill: {
    position: 'absolute',
    bottom: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
    borderWidth: 1,
  },
  peekPillText: {
    fontSize: 11,
    fontFamily: FONTS.bodySemiBold,
  },
});
