import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, G } from 'react-native-svg';

import { AppText as Text } from '@/components/AppText';
import { SoftSegmentedControl } from '@/components/SoftSegmentedControl';
import { SoftSheetModal } from '@/components/SoftSheetModal';
import { useAppSelector } from '@/store/AppContext';
import { FONTS } from '@/theme/typography';
import {
  EXPENSE_CATEGORIES,
  getCategoryById,
  type ExpenseCategory,
  type IoniconsName,
} from '@/types/app';
import {
  formatCurrency,
  formatDayMonthTR,
  MONTHS_TR,
  parseDateKey,
  toMonthKey,
} from '@/utils/dates';

type SummaryScope = 'month' | 'year' | 'all';
type MovementFilter = 'all' | 'expense' | 'income' | 'savings';

const SCOPE_OPTIONS = [
  { id: 'month' as const, label: 'Bu Ay' },
  { id: 'year' as const, label: 'Bu Yıl' },
  { id: 'all' as const, label: 'Tümü' },
];

const SLICE_COLORS = [
  '#0B63E5',
  '#10B981',
  '#F59E0B',
  '#E11D48',
  '#8B5CF6',
  '#06B6D4',
  '#EC4899',
  '#14B8A6',
  '#6366F1',
  '#84CC16',
];

interface CategorySlice {
  category: ExpenseCategory;
  total: number;
  pct: number;
  color: string;
}

interface MovementItem {
  id: string;
  kind: 'expense' | 'income' | 'savings';
  title: string;
  subtitle: string;
  date: string;
  amount: number;
  icon: IoniconsName;
}

interface WalletSummaryModalProps {
  visible: boolean;
  onClose: () => void;
}

const DONUT_SIZE = 166;
const DONUT_STROKE = 22;
const DONUT_RADIUS = (DONUT_SIZE - DONUT_STROKE) / 2 - 4;
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS;

const WalletSummaryContent = React.memo(function WalletSummaryContent({
  onClose,
}: {
  onClose: () => void;
}) {
  const state = useAppSelector((s) => s.state);
  const palette = useAppSelector((s) => s.palette);
  const todayKey = useAppSelector((s) => s.todayKey);

  const [scope, setScope] = useState<SummaryScope>('month');
  const [selectedCatId, setSelectedCatId] = useState<string | null>(null);
  const [catsExpanded, setCatsExpanded] = useState(false);
  const [movFilter, setMovFilter] = useState<MovementFilter>('all');
  const [movExpanded, setMovExpanded] = useState(false);

  const today = useMemo(() => parseDateKey(todayKey), [todayKey]);
  const monthPrefix = useMemo(
    () => toMonthKey(today.getFullYear(), today.getMonth()),
    [today]
  );
  const yearPrefix = `${today.getFullYear()}-`;

  const expenseCategories = useMemo(
    () =>
      state.expenseCategories && state.expenseCategories.length > 0
        ? state.expenseCategories
        : EXPENSE_CATEGORIES,
    [state.expenseCategories]
  );

  const fadeColors = useMemo<readonly [string, string, string]>(
    () =>
      palette.mode === 'dark'
        ? ['rgba(24, 28, 36, 0.06)', 'rgba(24, 28, 36, 0.86)', '#181C24']
        : ['rgba(255, 255, 255, 0.06)', 'rgba(255, 255, 255, 0.88)', '#FFFFFF'],
    [palette.mode]
  );

  const fmt = (val: number) => formatCurrency(val, state.currency);

  const {
    totalIncome,
    totalExpense,
    totalSavingsFlow,
    deductedSavings,
    netBalance,
    totalKumbaraPool,
    categorySlices,
    movements,
  } = useMemo(() => {
    const matchesScope = (dateStr: string) => {
      if (scope === 'month') return dateStr.startsWith(monthPrefix);
      if (scope === 'year') return dateStr.startsWith(yearPrefix);
      return true;
    };

    const scopedIncomes = state.incomes.filter((i) => matchesScope(i.date));
    const scopedExpenses = state.expenses.filter((e) => matchesScope(e.date));
    const scopedSavingsTxs = (state.savingsTransactions ?? []).filter((t) =>
      matchesScope(t.date)
    );

    const incSum = scopedIncomes.reduce((s, i) => s + i.amount, 0);
    const expSum = scopedExpenses.reduce((s, e) => s + e.amount, 0);
    let savFlow = 0;
    let savDeducted = 0;
    for (const tx of scopedSavingsTxs) {
      savFlow += tx.amount;
      if (tx.deductFromBalance) savDeducted += tx.amount;
    }

    const kumbaraPool = (state.savingsGoals ?? []).reduce((s, g) => s + g.saved, 0);

    // Build category totals for Pie/Donut chart
    const catMap = new Map<string, number>();
    for (const ex of scopedExpenses) {
      catMap.set(ex.category, (catMap.get(ex.category) ?? 0) + ex.amount);
    }
    const slices: CategorySlice[] = Array.from(catMap.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([catId, total], idx) => ({
        category: getCategoryById(catId, expenseCategories),
        total,
        pct: expSum > 0 ? Math.round((total / expSum) * 100) : 0,
        color: SLICE_COLORS[idx % SLICE_COLORS.length],
      }));

    // Unified chronological timeline (newest first)
    const feed: MovementItem[] = [];
    for (const ex of scopedExpenses) {
      const cat = getCategoryById(ex.category, expenseCategories);
      feed.push({
        id: `m_exp_${ex.id}`,
        kind: 'expense',
        title: ex.title,
        subtitle: cat.label,
        date: ex.date,
        amount: -ex.amount,
        icon: cat.icon,
      });
    }
    for (const inc of scopedIncomes) {
      feed.push({
        id: `m_inc_${inc.id}`,
        kind: 'income',
        title: inc.title,
        subtitle: 'Gelir',
        date: inc.date,
        amount: inc.amount,
        icon: 'arrow-down-circle-outline',
      });
    }
    for (const tx of scopedSavingsTxs) {
      feed.push({
        id: `m_sav_${tx.id}`,
        kind: 'savings',
        title: tx.goalTitle,
        subtitle: tx.deductFromBalance
          ? tx.amount >= 0
            ? 'Kumbara · Bakiyeden düştü'
            : 'Kumbaradan çekildi · Bakiyeye döndü'
          : tx.amount >= 0
          ? 'Kumbara · Harici birikim'
          : 'Kumbaradan çekildi',
        date: tx.date,
        amount: tx.amount,
        icon: 'sparkles-outline',
      });
    }
    feed.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

    return {
      totalIncome: incSum,
      totalExpense: expSum,
      totalSavingsFlow: Math.max(0, savFlow),
      deductedSavings: savDeducted,
      netBalance: incSum - expSum - savDeducted,
      totalKumbaraPool: kumbaraPool,
      categorySlices: slices,
      movements: feed,
    };
  }, [
    scope,
    monthPrefix,
    yearPrefix,
    state.incomes,
    state.expenses,
    state.savingsTransactions,
    state.savingsGoals,
    expenseCategories,
  ]);

  const activeSlice = useMemo(
    () => categorySlices.find((c) => c.category.id === selectedCatId) ?? null,
    [categorySlices, selectedCatId]
  );

  // Compute SVG donut dash segments
  const donutSegments = useMemo(() => {
    if (totalExpense <= 0 || categorySlices.length === 0) return [];
    let cumulative = 0;
    const gap = categorySlices.length > 1 ? 2.5 : 0;
    return categorySlices.map((slice) => {
      const ratio = slice.total / totalExpense;
      const segLen = Math.max(2, ratio * DONUT_CIRCUMFERENCE - gap);
      const offset = -cumulative * DONUT_CIRCUMFERENCE;
      cumulative += ratio;
      return {
        ...slice,
        segLen,
        offset,
      };
    });
  }, [categorySlices, totalExpense]);

  const catsExpandable = categorySlices.length > 4;
  const displayedCats =
    catsExpandable && !catsExpanded ? categorySlices.slice(0, 4) : categorySlices;
  const peekCat = catsExpandable && !catsExpanded ? categorySlices[4] : null;

  const filteredMovements = useMemo(
    () =>
      movFilter === 'all'
        ? movements
        : movements.filter((m) => m.kind === movFilter),
    [movements, movFilter]
  );
  const movExpandable = filteredMovements.length > 5;
  const displayedMovs =
    movExpandable && !movExpanded
      ? filteredMovements.slice(0, 5)
      : filteredMovements;
  const peekMov = movExpandable && !movExpanded ? filteredMovements[5] : null;

  const scopeSubtitle =
    scope === 'month'
      ? `${MONTHS_TR[today.getMonth()]} ${today.getFullYear()} Özeti`
      : scope === 'year'
      ? `${today.getFullYear()} Yılı Özeti`
      : 'Tüm Zamanlar Özeti';

  return (
    <View style={styles.root}>
      {/* Modal Header */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: palette.ink }]}>Cüzdan Özeti</Text>
          <Text style={[styles.subtitle, { color: palette.muted }]}>{scopeSubtitle}</Text>
        </View>
        <Pressable
          onPress={onClose}
          style={[styles.closeBtn, { backgroundColor: palette.surfaceSoft }]}
        >
          <Ionicons name="close" size={18} color={palette.muted} />
        </Pressable>
      </View>

      {/* Period Switcher */}
      <SoftSegmentedControl
        options={SCOPE_OPTIONS}
        value={scope}
        onChange={(next) => {
          setScope(next);
          setSelectedCatId(null);
          setCatsExpanded(false);
          setMovExpanded(false);
        }}
        fontSize={12}
        style={{ marginBottom: 14 }}
      />

      {/* 2x2 Summary KPI Grid */}
      <View style={styles.kpiGrid}>
        <View
          style={[
            styles.kpiCard,
            { backgroundColor: palette.surfaceTint, borderColor: palette.borderSoft },
          ]}
        >
          <Text style={[styles.kpiLabel, { color: palette.muted }]}>Toplam Gelir</Text>
          <Text style={[styles.kpiVal, { color: palette.emerald }]}>
            {fmt(totalIncome)}
          </Text>
        </View>
        <View
          style={[
            styles.kpiCard,
            { backgroundColor: palette.surfaceTint, borderColor: palette.borderSoft },
          ]}
        >
          <Text style={[styles.kpiLabel, { color: palette.muted }]}>Toplam Gider</Text>
          <Text style={[styles.kpiVal, { color: palette.rose }]}>
            {fmt(totalExpense)}
          </Text>
        </View>
        <View
          style={[
            styles.kpiCard,
            { backgroundColor: palette.surfaceTint, borderColor: palette.borderSoft },
          ]}
        >
          <Text style={[styles.kpiLabel, { color: palette.muted }]}>
            {scope === 'all' ? 'Toplam Kumbara' : 'Kumbaraya Ayrılan'}
          </Text>
          <Text style={[styles.kpiVal, { color: palette.blue }]}>
            {fmt(scope === 'all' ? totalKumbaraPool : totalSavingsFlow)}
          </Text>
          {scope !== 'all' && totalKumbaraPool > 0 && (
            <Text style={[styles.kpiSub, { color: palette.mutedLight }]}>
              Havuz: {fmt(totalKumbaraPool)}
            </Text>
          )}
        </View>
        <View
          style={[
            styles.kpiCard,
            { backgroundColor: palette.surfaceTint, borderColor: palette.borderSoft },
          ]}
        >
          <Text style={[styles.kpiLabel, { color: palette.muted }]}>Harcanabilir Kalan</Text>
          <Text
            style={[
              styles.kpiVal,
              { color: netBalance < 0 ? palette.rose : palette.ink },
            ]}
          >
            {fmt(netBalance)}
          </Text>
          {deductedSavings > 0 && (
            <Text style={[styles.kpiSub, { color: palette.mutedLight }]}>
              -{fmt(deductedSavings)} kumbara
            </Text>
          )}
        </View>
      </View>

      {/* SVG Donut / Pie Chart + Category Breakdown */}
      <View
        style={[
          styles.sectionBox,
          { backgroundColor: palette.surfaceTint, borderColor: palette.borderSoft },
        ]}
      >
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: palette.ink }]}>
            Kategori Dağılımı ({categorySlices.length})
          </Text>
          {catsExpandable && (
            <Pressable
              onPress={() => setCatsExpanded((v) => !v)}
              hitSlop={8}
            >
              <Text style={[styles.toggleLink, { color: palette.blue }]}>
                {catsExpanded ? 'Daralt' : 'Tümü'}
              </Text>
            </Pressable>
          )}
        </View>

        {categorySlices.length === 0 ? (
          <Text style={[styles.emptyText, { color: palette.muted }]}>
            Bu dönem için kayıtlı harcama bulunmuyor.
          </Text>
        ) : (
          <>
            {/* Interactive Donut Chart */}
            <View style={styles.donutWrap}>
              <Svg width={DONUT_SIZE} height={DONUT_SIZE}>
                <G
                  rotation={-90}
                  origin={`${DONUT_SIZE / 2}, ${DONUT_SIZE / 2}`}
                >
                  <Circle
                    cx={DONUT_SIZE / 2}
                    cy={DONUT_SIZE / 2}
                    r={DONUT_RADIUS}
                    stroke={palette.borderSoft}
                    strokeWidth={DONUT_STROKE}
                    fill="none"
                  />
                  {donutSegments.map((seg) => {
                    const isFocused =
                      !selectedCatId || selectedCatId === seg.category.id;
                    return (
                      <Circle
                        key={seg.category.id}
                        cx={DONUT_SIZE / 2}
                        cy={DONUT_SIZE / 2}
                        r={DONUT_RADIUS}
                        stroke={seg.color}
                        strokeWidth={
                          selectedCatId === seg.category.id
                            ? DONUT_STROKE + 4
                            : DONUT_STROKE
                        }
                        strokeDasharray={`${seg.segLen} ${DONUT_CIRCUMFERENCE}`}
                        strokeDashoffset={seg.offset}
                        strokeLinecap="butt"
                        opacity={isFocused ? 1 : 0.28}
                        fill="none"
                      />
                    );
                  })}
                </G>
              </Svg>
              <Pressable
                onPress={() => setSelectedCatId(null)}
                style={styles.donutCenter}
              >
                <Text
                  numberOfLines={1}
                  style={[styles.donutCenterLabel, { color: palette.muted }]}
                >
                  {activeSlice ? activeSlice.category.label : 'Toplam Gider'}
                </Text>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={[
                    styles.donutCenterVal,
                    { color: activeSlice ? activeSlice.color : palette.ink },
                  ]}
                >
                  {fmt(activeSlice ? activeSlice.total : totalExpense)}
                </Text>
                {activeSlice && (
                  <Text style={[styles.donutCenterPct, { color: palette.muted }]}>
                    %{activeSlice.pct}
                  </Text>
                )}
              </Pressable>
            </View>

            {/* Category Rows with Fadeout */}
            <View style={{ gap: 7, marginTop: 10 }}>
              {displayedCats.map((slice) => {
                const isSelected = selectedCatId === slice.category.id;
                return (
                  <Pressable
                    key={slice.category.id}
                    onPress={() =>
                      setSelectedCatId((prev) =>
                        prev === slice.category.id ? null : slice.category.id
                      )
                    }
                    style={[
                      styles.catRow,
                      {
                        backgroundColor: isSelected
                          ? palette.blueSoft
                          : palette.surface,
                        borderColor: isSelected ? slice.color : palette.borderSoft,
                      },
                    ]}
                  >
                    <View style={[styles.catDot, { backgroundColor: slice.color }]} />
                    <Ionicons
                      name={slice.category.icon}
                      size={14}
                      color={slice.color}
                    />
                    <Text
                      numberOfLines={1}
                      style={[styles.catName, { color: palette.ink }]}
                    >
                      {slice.category.label}
                    </Text>
                    <Text style={[styles.catPct, { color: palette.muted }]}>
                      %{slice.pct}
                    </Text>
                    <Text style={[styles.catAmt, { color: palette.ink }]}>
                      {fmt(slice.total)}
                    </Text>
                  </Pressable>
                );
              })}

              {peekCat && (
                <Pressable
                  onPress={() => setCatsExpanded(true)}
                  style={styles.peekWrap}
                >
                  <View
                    pointerEvents="none"
                    style={[
                      styles.catRow,
                      {
                        backgroundColor: palette.surface,
                        borderColor: palette.borderSoft,
                      },
                    ]}
                  >
                    <View style={[styles.catDot, { backgroundColor: peekCat.color }]} />
                    <Ionicons name={peekCat.category.icon} size={14} color={peekCat.color} />
                    <Text style={[styles.catName, { color: palette.ink }]}>
                      {peekCat.category.label}
                    </Text>
                    <Text style={[styles.catAmt, { color: palette.ink }]}>
                      {fmt(peekCat.total)}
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
                      +{categorySlices.length - 4} kategori daha
                    </Text>
                    <Ionicons name="chevron-down" size={12} color={palette.blue} />
                  </View>
                </Pressable>
              )}
            </View>
          </>
        )}
      </View>

      {/* Detailed Movements Timeline (Ne, Ne Zaman, Ne Kadar) with Fadeout */}
      <View
        style={[
          styles.sectionBox,
          { backgroundColor: palette.surfaceTint, borderColor: palette.borderSoft },
        ]}
      >
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: palette.ink }]}>
            Detaylı Hareketler ({filteredMovements.length})
          </Text>
          {movExpandable && (
            <Pressable
              onPress={() => setMovExpanded((v) => !v)}
              hitSlop={8}
            >
              <Text style={[styles.toggleLink, { color: palette.blue }]}>
                {movExpanded ? 'Daralt' : 'Tümü'}
              </Text>
            </Pressable>
          )}
        </View>

        <View style={styles.filterRow}>
          {(
            [
              { id: 'all', label: 'Tümü' },
              { id: 'expense', label: 'Gider' },
              { id: 'income', label: 'Gelir' },
              { id: 'savings', label: 'Birikim' },
            ] as const
          ).map((f) => {
            const active = movFilter === f.id;
            return (
              <Pressable
                key={f.id}
                onPress={() => {
                  setMovFilter(f.id);
                  setMovExpanded(false);
                }}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: active ? palette.blue : palette.surface,
                    borderColor: active ? palette.blue : palette.borderSoft,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterPillText,
                    { color: active ? '#FFFFFF' : palette.inkSecondary },
                  ]}
                >
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {filteredMovements.length === 0 ? (
          <Text style={[styles.emptyText, { color: palette.muted }]}>
            Seçili filtre için kayıtlı hareket yok.
          </Text>
        ) : (
          <View style={{ gap: 7 }}>
            {displayedMovs.map((m) => {
              const dObj = parseDateKey(m.date);
              const amtColor =
                m.kind === 'income'
                  ? palette.emerald
                  : m.kind === 'savings'
                  ? palette.blue
                  : palette.rose;
              const prefix =
                m.kind === 'income'
                  ? '+'
                  : m.kind === 'savings'
                  ? m.amount >= 0
                    ? '→ '
                    : '← '
                  : '-';
              return (
                <View
                  key={m.id}
                  style={[
                    styles.movRow,
                    {
                      backgroundColor: palette.surface,
                      borderColor: palette.borderSoft,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.movIconBox,
                      {
                        backgroundColor:
                          m.kind === 'income'
                            ? palette.emeraldBg
                            : m.kind === 'savings'
                            ? palette.blueSoft
                            : palette.roseSoft,
                      },
                    ]}
                  >
                    <Ionicons name={m.icon} size={14} color={amtColor} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text
                      numberOfLines={1}
                      style={[styles.movTitle, { color: palette.ink }]}
                    >
                      {m.title}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={[styles.movMeta, { color: palette.muted }]}
                    >
                      {m.subtitle} · {formatDayMonthTR(dObj)} {dObj.getFullYear()}
                    </Text>
                  </View>
                  <Text style={[styles.movAmt, { color: amtColor }]}>
                    {prefix}
                    {fmt(Math.abs(m.amount))}
                  </Text>
                </View>
              );
            })}

            {peekMov && (
              <Pressable
                onPress={() => setMovExpanded(true)}
                style={styles.peekWrap}
              >
                <View
                  pointerEvents="none"
                  style={[
                    styles.movRow,
                    {
                      backgroundColor: palette.surface,
                      borderColor: palette.borderSoft,
                    },
                  ]}
                >
                  <View
                    style={[styles.movIconBox, { backgroundColor: palette.surfaceSoft }]}
                  >
                    <Ionicons name={peekMov.icon} size={14} color={palette.muted} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={[styles.movTitle, { color: palette.ink }]}>
                      {peekMov.title}
                    </Text>
                    <Text numberOfLines={1} style={[styles.movMeta, { color: palette.muted }]}>
                      {peekMov.subtitle}
                    </Text>
                  </View>
                  <Text style={[styles.movAmt, { color: palette.muted }]}>
                    {fmt(Math.abs(peekMov.amount))}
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
                    +{filteredMovements.length - 5} hareket daha göster
                  </Text>
                  <Ionicons name="chevron-down" size={12} color={palette.blue} />
                </View>
              </Pressable>
            )}
          </View>
        )}
      </View>
    </View>
  );
});

export const WalletSummaryModal = React.memo(function WalletSummaryModal({
  visible,
  onClose,
}: WalletSummaryModalProps) {
  return (
    <SoftSheetModal visible={visible} onClose={onClose} deferHeavyContent>
      <WalletSummaryContent onClose={onClose} />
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
    fontSize: 16,
    fontFamily: FONTS.displayBold,
    fontVariant: ['tabular-nums'],
    marginTop: 3,
  },
  kpiSub: {
    fontSize: 10.5,
    fontFamily: FONTS.bodyRegular,
    marginTop: 2,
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
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 14,
    fontFamily: FONTS.bodyBold,
  },
  toggleLink: {
    fontSize: 12,
    fontFamily: FONTS.bodySemiBold,
  },
  emptyText: {
    fontSize: 12,
    fontFamily: FONTS.bodyRegular,
    textAlign: 'center',
    paddingVertical: 14,
  },
  donutWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 4,
    position: 'relative',
  },
  donutCenter: {
    position: 'absolute',
    width: 102,
    alignItems: 'center',
    justifyContent: 'center',
  },
  donutCenterLabel: {
    fontSize: 10.5,
    fontFamily: FONTS.bodyMedium,
  },
  donutCenterVal: {
    fontSize: 15,
    fontFamily: FONTS.displayBold,
    fontVariant: ['tabular-nums'],
    marginTop: 1,
  },
  donutCenterPct: {
    fontSize: 10.5,
    fontFamily: FONTS.bodySemiBold,
    marginTop: 1,
  },
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  catDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  catName: {
    flex: 1,
    fontSize: 12.5,
    fontFamily: FONTS.bodyMedium,
  },
  catPct: {
    fontSize: 11.5,
    fontFamily: FONTS.bodyRegular,
    fontVariant: ['tabular-nums'],
  },
  catAmt: {
    fontSize: 12.5,
    fontFamily: FONTS.bodySemiBold,
    fontVariant: ['tabular-nums'],
  },
  filterRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 10,
  },
  filterPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
    borderWidth: 1,
  },
  filterPillText: {
    fontSize: 11.5,
    fontFamily: FONTS.bodyMedium,
  },
  movRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  movIconBox: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  movTitle: {
    fontSize: 12.5,
    fontFamily: FONTS.bodyMedium,
  },
  movMeta: {
    fontSize: 10.5,
    fontFamily: FONTS.bodyRegular,
    marginTop: 1,
  },
  movAmt: {
    fontSize: 12.5,
    fontFamily: FONTS.bodySemiBold,
    fontVariant: ['tabular-nums'],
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
