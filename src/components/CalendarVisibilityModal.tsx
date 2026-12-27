import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { AppText as Text } from '@/components/AppText';
import { SoftSegmentedControl } from '@/components/SoftSegmentedControl';
import { SoftSheetModal } from '@/components/SoftSheetModal';
import { useAppActions, useAppSelector } from '@/store/AppContext';
import { FONTS } from '@/theme/typography';
import {
  EXPENSE_CATEGORIES,
  type CalendarVisibilityPrefs,
  type ExpenseCategoryId,
} from '@/types/app';
import { formatCurrency } from '@/utils/dates';
import { getFrequencyLabelTR, getHabitFrequency, getHabitIntervalDays, getIntervalLabelTR } from '@/utils/habitVisibility';
import { getRecurringScheduleLabel, isRecurringIncome } from '@/utils/recurring';

const MODE_TAB_OPTIONS = [
  { id: 'habits' as const, label: 'Zincir Takvimi' },
  { id: 'finance' as const, label: 'Cüzdan Takvimi' },
];

interface CalendarVisibilityModalProps {
  visible: boolean;
  mode: 'habits' | 'finance';
  /** Show Zincir | Cüzdan tab switcher inside the modal (used from Profile › Takvim). */
  showModeTabs?: boolean;
  onClose: () => void;
}

export function countHiddenInCalendarMode(
  prefs: CalendarVisibilityPrefs | undefined,
  mode: 'habits' | 'finance'
): number {
  if (!prefs) return 0;
  if (mode === 'habits') {
    return (prefs.hiddenHabitIds?.length ?? 0) + (prefs.hideFreezeBadges ? 1 : 0);
  }
  return (
    (prefs.hiddenCategoryIds?.length ?? 0) +
    (prefs.hiddenRecurringIds?.length ?? 0) +
    (prefs.hideDailyExpenses ? 1 : 0) +
    (prefs.hideIncomes ? 1 : 0) +
    (prefs.hideSavings ? 1 : 0)
  );
}

const CalendarVisibilityContent = React.memo(function CalendarVisibilityContent({
  mode: initialMode,
  showModeTabs = false,
  onClose,
}: {
  mode: 'habits' | 'finance';
  showModeTabs?: boolean;
  onClose: () => void;
}) {
  const [activeMode, setActiveMode] = useState<'habits' | 'finance'>(initialMode);
  useEffect(() => {
    setActiveMode(initialMode);
  }, [initialMode]);
  const mode = showModeTabs ? activeMode : initialMode;

  const state = useAppSelector((s) => s.state);
  const palette = useAppSelector((s) => s.palette);
  const { updateCalendarVisibility } = useAppActions();

  const prefs = useMemo(() => state.calendarVisibility ?? {}, [state.calendarVisibility]);
  const hiddenHabitSet = useMemo(
    () => new Set(prefs.hiddenHabitIds ?? []),
    [prefs.hiddenHabitIds]
  );
  const hiddenCatSet = useMemo(
    () => new Set(prefs.hiddenCategoryIds ?? []),
    [prefs.hiddenCategoryIds]
  );
  const hiddenRecSet = useMemo(
    () => new Set(prefs.hiddenRecurringIds ?? []),
    [prefs.hiddenRecurringIds]
  );

  const expenseCategories = useMemo(
    () =>
      state.expenseCategories && state.expenseCategories.length > 0
        ? state.expenseCategories
        : EXPENSE_CATEGORIES,
    [state.expenseCategories]
  );

  const recurringLeafItems = useMemo(
    () => state.recurringPayments.filter((r) => r.amount > 0),
    [state.recurringPayments]
  );

  const hiddenCount = countHiddenInCalendarMode(prefs, mode);

  const toggleHabit = (habitId: string) => {
    updateCalendarVisibility((prev) => {
      const list = prev.hiddenHabitIds ?? [];
      const exists = list.includes(habitId);
      return {
        ...prev,
        hiddenHabitIds: exists
          ? list.filter((id) => id !== habitId)
          : [...list, habitId],
      };
    });
  };

  const toggleCategory = (catId: ExpenseCategoryId) => {
    updateCalendarVisibility((prev) => {
      const list = prev.hiddenCategoryIds ?? [];
      const exists = list.includes(catId);
      return {
        ...prev,
        hiddenCategoryIds: exists
          ? list.filter((id) => id !== catId)
          : [...list, catId],
      };
    });
  };

  const toggleRecurring = (recId: string) => {
    updateCalendarVisibility((prev) => {
      const list = prev.hiddenRecurringIds ?? [];
      const exists = list.includes(recId);
      return {
        ...prev,
        hiddenRecurringIds: exists
          ? list.filter((id) => id !== recId)
          : [...list, recId],
      };
    });
  };

  const resetCurrentMode = () => {
    updateCalendarVisibility((prev) =>
      mode === 'habits'
        ? { ...prev, hiddenHabitIds: [], hideFreezeBadges: false }
        : {
            ...prev,
            hiddenCategoryIds: [],
            hiddenRecurringIds: [],
            hideDailyExpenses: false,
            hideIncomes: false,
            hideSavings: false,
          }
    );
  };

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: palette.ink }]}>
            {showModeTabs
              ? 'Takvim Görünüm Ayarları'
              : mode === 'habits'
              ? 'Takvimde Görünecek Zincirler'
              : 'Takvimde Görünecek Cüzdan'}
          </Text>
          <Text style={[styles.subtitle, { color: palette.muted }]}>
            Sadece takvim görünümünü filtreler; skor ve bakiyen etkilenmez.
          </Text>
        </View>
        <Pressable
          onPress={onClose}
          style={[styles.closeBtn, { backgroundColor: palette.surfaceSoft }]}
        >
          <Ionicons name="close" size={18} color={palette.muted} />
        </Pressable>
      </View>

      {showModeTabs && (
        <SoftSegmentedControl
          options={MODE_TAB_OPTIONS}
          value={activeMode}
          onChange={setActiveMode}
          fontSize={12}
          style={{ marginBottom: 12 }}
        />
      )}

      {hiddenCount > 0 && (
        <View style={styles.resetBar}>
          <Text style={[styles.resetInfo, { color: palette.blue }]}>
            {hiddenCount} öğe takvimde gizli
          </Text>
          <Pressable
            onPress={resetCurrentMode}
            style={({ pressed }) => [
              styles.resetBtn,
              { backgroundColor: palette.blueSoft },
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="eye-outline" size={13} color={palette.blue} />
            <Text style={[styles.resetBtnText, { color: palette.blue }]}>
              Tümünü Göster
            </Text>
          </Pressable>
        </View>
      )}

      {mode === 'habits' ? (
        <View style={{ gap: 10 }}>
          {/* Mola badges toggle */}
          <View
            style={[
              styles.toggleRow,
              { backgroundColor: palette.surfaceTint, borderColor: palette.borderSoft },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: palette.ink }]}>
                ❄ Mola Günleri
              </Text>
              <Text style={[styles.rowSub, { color: palette.muted }]}>
                Mola rozetlerini takvim hücrelerinde göster
              </Text>
            </View>
            <Switch
              value={!prefs.hideFreezeBadges}
              onValueChange={(val) =>
                updateCalendarVisibility((prev) => ({
                  ...prev,
                  hideFreezeBadges: !val,
                }))
              }
              trackColor={{ false: palette.border, true: palette.blue }}
              thumbColor="#FFFFFF"
            />
          </View>

          <Text style={[styles.sectionLabel, { color: palette.muted }]}>
            ALIŞKANLIK & RUTİNLER ({state.habits.length})
          </Text>

          {state.habits.length === 0 ? (
            <Text style={[styles.emptyText, { color: palette.mutedLight }]}>
              Henüz alışkanlık eklenmedi.
            </Text>
          ) : (
            <View style={{ gap: 7 }}>
              {state.habits.map((h) => {
                const visibleInCal = !hiddenHabitSet.has(h.id);
                const freq = getHabitFrequency(h);
                const interval = getHabitIntervalDays(h);
                const meta =
                  freq === 'daily' && interval > 1
                    ? getIntervalLabelTR(interval)
                    : getFrequencyLabelTR(freq);
                return (
                  <View
                    key={h.id}
                    style={[
                      styles.toggleRow,
                      {
                        backgroundColor: palette.surfaceTint,
                        borderColor: visibleInCal
                          ? palette.borderSoft
                          : palette.border,
                        opacity: visibleInCal ? 1 : 0.72,
                      },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.rowTitle,
                          { color: visibleInCal ? palette.ink : palette.muted },
                        ]}
                      >
                        {h.title}
                      </Text>
                      <Text style={[styles.rowSub, { color: palette.mutedLight }]}>
                        {meta}
                        {h.type === 'routine' && h.steps?.length
                          ? ` · ${h.steps.length} adım`
                          : ''}
                      </Text>
                    </View>
                    <Switch
                      value={visibleInCal}
                      onValueChange={() => toggleHabit(h.id)}
                      trackColor={{ false: palette.border, true: palette.emerald }}
                      thumbColor="#FFFFFF"
                    />
                  </View>
                );
              })}
            </View>
          )}
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          {/* Type-level switches */}
          <View style={{ gap: 7 }}>
            <Text style={[styles.sectionLabel, { color: palette.muted }]}>
              İŞLEM TÜRLERİ
            </Text>
            <View
              style={[
                styles.toggleRow,
                { backgroundColor: palette.surfaceTint, borderColor: palette.borderSoft },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: palette.ink }]}>
                  Günlük Harcamalar
                </Text>
                <Text style={[styles.rowSub, { color: palette.muted }]}>
                  Tek seferlik harcamaları takvimde göster
                </Text>
              </View>
              <Switch
                value={!prefs.hideDailyExpenses}
                onValueChange={(val) =>
                  updateCalendarVisibility((prev) => ({
                    ...prev,
                    hideDailyExpenses: !val,
                  }))
                }
                trackColor={{ false: palette.border, true: palette.blue }}
                thumbColor="#FFFFFF"
              />
            </View>

            <View
              style={[
                styles.toggleRow,
                { backgroundColor: palette.surfaceTint, borderColor: palette.borderSoft },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: palette.ink }]}>
                  Gelir Kayıtları
                </Text>
                <Text style={[styles.rowSub, { color: palette.muted }]}>
                  Gün detayında eklenen gelirleri göster
                </Text>
              </View>
              <Switch
                value={!prefs.hideIncomes}
                onValueChange={(val) =>
                  updateCalendarVisibility((prev) => ({
                    ...prev,
                    hideIncomes: !val,
                  }))
                }
                trackColor={{ false: palette.border, true: palette.emerald }}
                thumbColor="#FFFFFF"
              />
            </View>

            <View
              style={[
                styles.toggleRow,
                { backgroundColor: palette.surfaceTint, borderColor: palette.borderSoft },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: palette.ink }]}>
                  Kumbara Hareketleri
                </Text>
                <Text style={[styles.rowSub, { color: palette.muted }]}>
                  Gün detayında birikim giriş/çıkışlarını göster
                </Text>
              </View>
              <Switch
                value={!prefs.hideSavings}
                onValueChange={(val) =>
                  updateCalendarVisibility((prev) => ({
                    ...prev,
                    hideSavings: !val,
                  }))
                }
                trackColor={{ false: palette.border, true: palette.blue }}
                thumbColor="#FFFFFF"
              />
            </View>
          </View>

          {/* Expense Category visibility chips */}
          <View style={{ gap: 7 }}>
            <Text style={[styles.sectionLabel, { color: palette.muted }]}>
              HARCAMA KATEGORİLERİ (DOKUNARAK GİZLE)
            </Text>
            <View style={styles.chipsWrap}>
              {expenseCategories.map((cat) => {
                const isHidden = hiddenCatSet.has(cat.id);
                return (
                  <Pressable
                    key={cat.id}
                    onPress={() => toggleCategory(cat.id)}
                    style={({ pressed }) => [
                      styles.catChip,
                      {
                        backgroundColor: isHidden
                          ? palette.surfaceSoft
                          : palette.blueSoft,
                        borderColor: isHidden ? palette.border : palette.blue,
                        opacity: isHidden ? 0.6 : 1,
                      },
                      pressed && styles.pressed,
                    ]}
                  >
                    <Ionicons
                      name={isHidden ? 'eye-off-outline' : cat.icon}
                      size={13}
                      color={isHidden ? palette.muted : palette.blue}
                    />
                    <Text
                      style={[
                        styles.catChipText,
                        { color: isHidden ? palette.muted : palette.ink },
                        isHidden && styles.strikeText,
                      ]}
                    >
                      {cat.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Individual recurring payments/incomes */}
          {recurringLeafItems.length > 0 && (
            <View style={{ gap: 7 }}>
              <Text style={[styles.sectionLabel, { color: palette.muted }]}>
                DÜZENLİ İŞLEMLER ({recurringLeafItems.length})
              </Text>
              {recurringLeafItems.map((rec) => {
                const visibleInCal = !hiddenRecSet.has(rec.id);
                const isInc = isRecurringIncome(rec);
                return (
                  <View
                    key={rec.id}
                    style={[
                      styles.toggleRow,
                      {
                        backgroundColor: palette.surfaceTint,
                        borderColor: palette.borderSoft,
                        opacity: visibleInCal ? 1 : 0.72,
                      },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.rowTitle,
                          { color: visibleInCal ? palette.ink : palette.muted },
                        ]}
                      >
                        {rec.title}
                      </Text>
                      <Text style={[styles.rowSub, { color: palette.mutedLight }]}>
                        {isInc ? 'Gelir · ' : ''}
                        {getRecurringScheduleLabel(rec)} ·{' '}
                        {formatCurrency(rec.amount, state.currency)}
                      </Text>
                    </View>
                    <Switch
                      value={visibleInCal}
                      onValueChange={() => toggleRecurring(rec.id)}
                      trackColor={{ false: palette.border, true: palette.blue }}
                      thumbColor="#FFFFFF"
                    />
                  </View>
                );
              })}
            </View>
          )}
        </View>
      )}
    </View>
  );
});

export const CalendarVisibilityModal = React.memo(function CalendarVisibilityModal({
  visible,
  mode,
  showModeTabs = false,
  onClose,
}: CalendarVisibilityModalProps) {
  return (
    <SoftSheetModal visible={visible} onClose={onClose} deferHeavyContent>
      <CalendarVisibilityContent
        mode={mode}
        showModeTabs={showModeTabs}
        onClose={onClose}
      />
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
    gap: 10,
    marginBottom: 12,
  },
  title: {
    fontSize: 17,
    fontFamily: FONTS.pageTitle,
    letterSpacing: -0.2,
  },
  subtitle: {
    fontSize: 11.5,
    fontFamily: FONTS.bodyRegular,
    marginTop: 2,
    lineHeight: 16,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  resetInfo: {
    fontSize: 12,
    fontFamily: FONTS.bodySemiBold,
  },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
  },
  resetBtnText: {
    fontSize: 11.5,
    fontFamily: FONTS.bodySemiBold,
  },
  sectionLabel: {
    fontSize: 11,
    fontFamily: FONTS.bodyBold,
    letterSpacing: 0.4,
    marginTop: 2,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  rowTitle: {
    fontSize: 13.5,
    fontFamily: FONTS.bodySemiBold,
  },
  rowSub: {
    fontSize: 11,
    fontFamily: FONTS.bodyRegular,
    marginTop: 1,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 99,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  catChipText: {
    fontSize: 12,
    fontFamily: FONTS.bodyMedium,
  },
  strikeText: {
    textDecorationLine: 'line-through',
  },
  emptyText: {
    fontSize: 12,
    fontFamily: FONTS.bodyRegular,
    textAlign: 'center',
    paddingVertical: 12,
  },
  pressed: {
    opacity: 0.8,
  },
});
