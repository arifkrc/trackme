import React, { useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

import { SoftSheetModal } from '@/components/SoftSheetModal';
import { useAppStore } from '@/store/AppContext';
import type { GoalPeriod } from '@/types/app';
import { formatCurrencyTRY, formatDayMonthTR, parseDateKey } from '@/utils/dates';
import { buildWrappedShareText, computeWrappedReport } from '@/utils/wrappedStats';

interface WrappedReportModalProps {
  visible: boolean;
  onClose: () => void;
}

const PERIOD_TABS: { id: GoalPeriod; label: string }[] = [
  { id: 'weekly', label: 'Haftalık' },
  { id: 'monthly', label: 'Aylık' },
  { id: 'yearly', label: 'Yıllık' },
];

export function WrappedReportModal({ visible, onClose }: WrappedReportModalProps) {
  const { state, palette } = useAppStore();
  const [period, setPeriod] = useState<GoalPeriod>('monthly');
  const [copiedNotice, setCopiedNotice] = useState(false);

  const report = useMemo(
    () => computeWrappedReport(period, state),
    [period, state]
  );

  const handleShare = async () => {
    const message = buildWrappedShareText(report, state.userName);
    if (Platform.OS === 'web') {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        navigator.clipboard.writeText(message).catch(() => {});
      }
      setCopiedNotice(true);
      setTimeout(() => setCopiedNotice(false), 1800);
      return;
    }
    try {
      await Share.share({ message });
    } catch {
      // User dismissed share sheet
    }
  };

  return (
    <SoftSheetModal visible={visible} onClose={onClose}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollBody}>
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={[styles.title, { color: palette.ink }]}>MeTracker Wrapped</Text>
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

        {/* Period Switcher */}
        <View style={[styles.segmentRow, { backgroundColor: palette.surfaceSoft }]}>
          {PERIOD_TABS.map((tab) => {
            const active = period === tab.id;
            return (
              <Pressable
                key={tab.id}
                onPress={() => setPeriod(tab.id)}
                style={[
                  styles.segmentBtn,
                  active && { backgroundColor: palette.surface },
                ]}
              >
                <Text
                  style={[
                    styles.segmentText,
                    { color: active ? palette.blue : palette.muted },
                  ]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Shareable Wrapped Hero Card */}
        <LinearGradient
          colors={['#1E40AF', '#007AFF', '#38BDF8']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroBanner}
        >
          <View style={styles.heroTopRow}>
            <View>
              <Text style={styles.heroEyebrow}>ZİNCİR WRAPPED</Text>
              <Text style={styles.heroScore}>
                {report.avgScore}
                <Text style={styles.heroScoreUnit}>/100</Text>
              </Text>
            </View>
            <Pressable
              onPress={handleShare}
              style={({ pressed }) => [styles.sharePill, pressed && styles.pressed]}
            >
              <Ionicons
                name={copiedNotice ? 'checkmark' : 'share-outline'}
                size={14}
                color="#FFFFFF"
              />
              <Text style={styles.sharePillText}>
                {copiedNotice ? 'Kopyalandı' : 'Paylaş'}
              </Text>
            </Pressable>
          </View>

          <View style={styles.heroMetrics}>
            <View style={styles.heroMetricBox}>
              <Text style={styles.heroMetricNum}>{report.completedDays}g</Text>
              <Text style={styles.heroMetricLbl}>Tamamlanan</Text>
            </View>
            <View style={styles.heroMetricBox}>
              <Text style={styles.heroMetricNum}>{report.brokenDays}g</Text>
              <Text style={styles.heroMetricLbl}>Kopan</Text>
            </View>
            <View style={styles.heroMetricBox}>
              <Text style={styles.heroMetricNum}>{report.longestStreak}g</Text>
              <Text style={styles.heroMetricLbl}>En Uzun Seri</Text>
            </View>
          </View>
        </LinearGradient>

        {/* Highlights Row: Best Weekday & Top Habit */}
        <View style={styles.insightsRow}>
          <View
            style={[
              styles.insightCard,
              { backgroundColor: palette.surfaceTint, borderColor: palette.border },
            ]}
          >
            <View style={[styles.insightIcon, { backgroundColor: palette.emeraldBg }]}>
              <Ionicons name="trophy-outline" size={16} color={palette.emerald} />
            </View>
            <Text style={[styles.insightLabel, { color: palette.muted }]}>En Güçlü Gün</Text>
            <Text numberOfLines={1} style={[styles.insightVal, { color: palette.ink }]}>
              {report.bestWeekdayLabel}
            </Text>
            <Text style={[styles.insightSub, { color: palette.emerald }]}>
              %{report.bestWeekdayPct} başarı
            </Text>
          </View>

          <View
            style={[
              styles.insightCard,
              { backgroundColor: palette.surfaceTint, borderColor: palette.border },
            ]}
          >
            <View style={[styles.insightIcon, { backgroundColor: palette.blueSoft }]}>
              <Ionicons name="flame-outline" size={16} color={palette.blue} />
            </View>
            <Text style={[styles.insightLabel, { color: palette.muted }]}>
              En İstikrarlı
            </Text>
            <Text numberOfLines={1} style={[styles.insightVal, { color: palette.ink }]}>
              {report.topHabitTitle}
            </Text>
            <Text style={[styles.insightSub, { color: palette.blue }]}>
              {report.topHabitCount} gün tamamlandı
            </Text>
          </View>
        </View>

        {/* Goal Reset Archive Section */}
        <View
          style={[
            styles.sectionCard,
            { backgroundColor: palette.surfaceTint, borderColor: palette.border },
          ]}
        >
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: palette.ink }]}>
              Hedef Arşivi ({report.archivedGoals.length})
            </Text>
            <Text style={[styles.sectionHint, { color: palette.mutedLight }]}>
              Sıfırlanan hedefler
            </Text>
          </View>

          {report.archivedGoals.length === 0 ? (
            <Text style={[styles.emptyText, { color: palette.muted }]}>
              Bu dönem için arşivlenmiş hedef yok. Bir hedefi sıfırladığında otomatik burada
              saklanır.
            </Text>
          ) : (
            <View style={{ gap: 8 }}>
              {report.archivedGoals.slice(0, 5).map((g) => {
                const pct = Math.min(100, Math.round((g.achieved / g.target) * 100));
                const hit = g.achieved >= g.target;
                return (
                  <View key={g.id} style={styles.archiveRow}>
                    <View style={styles.archiveTop}>
                      <Text numberOfLines={1} style={[styles.archiveTitle, { color: palette.ink }]}>
                        {g.title}
                      </Text>
                      <Text
                        style={[
                          styles.archivePct,
                          { color: hit ? palette.emerald : palette.blue },
                        ]}
                      >
                        {g.achieved}/{g.target} {g.unit} (%{pct})
                      </Text>
                    </View>
                    <View style={[styles.barTrack, { backgroundColor: palette.surfaceSoft }]}>
                      <View
                        style={[
                          styles.barFill,
                          {
                            width: `${pct}%`,
                            backgroundColor: hit ? palette.emerald : palette.blue,
                          },
                        ]}
                      />
                    </View>
                    <Text style={[styles.archiveDate, { color: palette.mutedLight }]}>
                      {formatDayMonthTR(parseDateKey(g.archivedAt))}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* Finance Snapshot */}
        <View
          style={[
            styles.sectionCard,
            { backgroundColor: palette.surfaceTint, borderColor: palette.border },
          ]}
        >
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: palette.ink }]}>Finans Özeti</Text>
            <View style={[styles.savingsChip, { backgroundColor: palette.emeraldBg }]}>
              <Text style={[styles.savingsChipText, { color: palette.emerald }]}>
                %{report.savingsRatePct} tasarruf
              </Text>
            </View>
          </View>

          <View style={styles.finGrid}>
            <View style={[styles.finBox, { backgroundColor: palette.surface }]}>
              <Text style={[styles.finLabel, { color: palette.muted }]}>Gelir</Text>
              <Text style={[styles.finVal, { color: palette.emerald }]}>
                {formatCurrencyTRY(report.totalIncome)}
              </Text>
            </View>
            <View style={[styles.finBox, { backgroundColor: palette.surface }]}>
              <Text style={[styles.finLabel, { color: palette.muted }]}>Gider</Text>
              <Text style={[styles.finVal, { color: palette.rose }]}>
                {formatCurrencyTRY(report.totalExpense)}
              </Text>
            </View>
          </View>

          {report.topCategories.length > 0 && (
            <View style={{ gap: 7, marginTop: 10 }}>
              {report.topCategories.map((c) => (
                <View key={c.category.id} style={styles.topCatRow}>
                  <View style={styles.topCatLeft}>
                    <Ionicons name={c.category.icon} size={14} color={palette.blue} />
                    <Text style={[styles.topCatName, { color: palette.inkSecondary }]}>
                      {c.category.label}
                    </Text>
                  </View>
                  <Text style={[styles.topCatVal, { color: palette.ink }]}>
                    {formatCurrencyTRY(c.total)}{' '}
                    <Text style={{ color: palette.muted, fontWeight: '500' }}>%{c.pct}</Text>
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    </SoftSheetModal>
  );
}

const styles = StyleSheet.create({
  scrollBody: {
    gap: 12,
    paddingBottom: 6,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 12,
    marginTop: 1,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentRow: {
    flexDirection: 'row',
    borderRadius: 15,
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 11,
    alignItems: 'center',
  },
  segmentText: {
    fontSize: 12,
    fontWeight: '700',
  },
  heroBanner: {
    borderRadius: 22,
    padding: 16,
    gap: 14,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  heroEyebrow: {
    fontSize: 10,
    fontWeight: '700',
    color: '#BAE6FD',
    letterSpacing: 1,
  },
  heroScore: {
    fontSize: 34,
    fontWeight: '800',
    color: '#FFFFFF',
    lineHeight: 38,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  heroScoreUnit: {
    fontSize: 16,
    fontWeight: '600',
    color: '#DBEAFE',
  },
  sharePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.20)',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 99,
  },
  sharePillText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.8,
  },
  heroMetrics: {
    flexDirection: 'row',
    gap: 8,
  },
  heroMetricBox: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: 14,
    paddingVertical: 8,
    alignItems: 'center',
  },
  heroMetricNum: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  heroMetricLbl: {
    fontSize: 10.5,
    color: '#E0F2FE',
    marginTop: 1,
    fontWeight: '500',
  },
  insightsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  insightCard: {
    flex: 1,
    borderRadius: 18,
    padding: 12,
    borderWidth: 1,
    gap: 4,
  },
  insightIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  insightLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  insightVal: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  insightSub: {
    fontSize: 11,
    fontWeight: '700',
  },
  sectionCard: {
    borderRadius: 20,
    padding: 14,
    borderWidth: 1,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  sectionHint: {
    fontSize: 11,
  },
  emptyText: {
    fontSize: 12,
    lineHeight: 17,
  },
  archiveRow: {
    gap: 4,
  },
  archiveTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  archiveTitle: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
  },
  archivePct: {
    fontSize: 11.5,
    fontWeight: '700',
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
  archiveDate: {
    fontSize: 10,
  },
  savingsChip: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 99,
  },
  savingsChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  finGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  finBox: {
    flex: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  finLabel: {
    fontSize: 11,
    fontWeight: '500',
  },
  finVal: {
    fontSize: 14,
    fontWeight: '800',
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  topCatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topCatLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  topCatName: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  topCatVal: {
    fontSize: 12.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
