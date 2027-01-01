import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { AppText as Text } from '@/components/AppText';
import { SoftSheetModal } from '@/components/SoftSheetModal';
import { useAppSelector, useTheme } from '@/store/AppContext';
import { FONTS } from '@/theme/typography';
import {
  EXPENSE_CATEGORIES,
  getCurrencyOption,
  type ExpenseCategoryId,
  type RecurringFrequency,
  type RecurringKind,
} from '@/types/app';
import {
  formatMoneyEditable,
  getTodayDate,
  parseMoneyInput,
  sanitizeMoneyInput,
} from '@/utils/dates';
import { getInstallmentEndPreviewTR } from '@/utils/recurring';

const INSTALLMENT_PRESETS = [0, 3, 6, 9, 12];

const SCHEDULE_MODES: { id: RecurringFrequency; label: string }[] = [
  { id: 'monthly', label: 'Ayın Günü' },
  { id: 'weekly', label: 'Haftalık' },
  { id: 'monthly_nth_weekday', label: 'Ayın Haftası' },
];

const NTH_OPTIONS: { value: number; label: string }[] = [
  { value: 1, label: '1.' },
  { value: 2, label: '2.' },
  { value: 3, label: '3.' },
  { value: 4, label: '4.' },
  { value: -1, label: 'Son' },
];

const WEEKDAY_CHIPS: { dayIndex: number; label: string }[] = [
  { dayIndex: 1, label: 'Pzt' },
  { dayIndex: 2, label: 'Sal' },
  { dayIndex: 3, label: 'Çar' },
  { dayIndex: 4, label: 'Per' },
  { dayIndex: 5, label: 'Cum' },
  { dayIndex: 6, label: 'Cmt' },
  { dayIndex: 0, label: 'Paz' },
];

interface AddRecurringModalProps {
  visible: boolean;
  defaultDay: number;
  editingId?: string | null;
  prefillParentTitle?: string;
  onClose: () => void;
  onSubmit: (params: {
    title: string;
    amount: number;
    kind?: RecurringKind;
    dayOfMonth: number;
    frequency?: RecurringFrequency;
    dayOfWeek?: number;
    nthOfMonth?: number;
    totalInstallments?: number;
    category: ExpenseCategoryId;
    parentTitle?: string;
  }) => void;
  onUpdate?: (params: {
    id: string;
    title: string;
    amount: number;
    kind?: RecurringKind;
    dayOfMonth: number;
    frequency?: RecurringFrequency;
    dayOfWeek?: number;
    nthOfMonth?: number;
    totalInstallments?: number;
    category: ExpenseCategoryId;
    parentTitle?: string;
  }) => void;
  onDelete?: (id: string) => void;
}

function AddRecurringModalContent({
  defaultDay,
  editingId,
  prefillParentTitle = '',
  onClose,
  onSubmit,
  onUpdate,
  onDelete,
}: Omit<AddRecurringModalProps, 'visible'>) {
  const { palette, currency } = useTheme();
  const recurringPayments = useAppSelector((s) => s.state.recurringPayments);
  const paymentGroups = useAppSelector((s) => s.state.paymentGroups);
  const savedCategories = useAppSelector((s) => s.state.expenseCategories);
  const categories =
    savedCategories && savedCategories.length > 0 ? savedCategories : EXPENSE_CATEGORIES;

  const currencySymbol = getCurrencyOption(currency).symbol;
  const editingItem = useMemo(
    () => (editingId ? recurringPayments.find((r) => r.id === editingId) ?? null : null),
    [editingId, recurringPayments]
  );

  const editingOwnsChildren = useMemo(
    () =>
      Boolean(
        editingItem && recurringPayments.some((r) => r.parentId === editingItem.id)
      ),
    [editingItem, recurringPayments]
  );

  const initialParentTitle = useMemo(() => {
    if (editingItem?.parentId) {
      return (
        recurringPayments.find((r) => r.id === editingItem.parentId)?.title ?? ''
      );
    }
    return editingItem ? '' : prefillParentTitle;
  }, [editingItem, prefillParentTitle, recurringPayments]);

  const availableGroups = useMemo(() => {
    const list = [...paymentGroups];
    if (
      initialParentTitle &&
      !list.some((g) => g.toLowerCase() === initialParentTitle.toLowerCase())
    ) {
      list.unshift(initialParentTitle);
    }
    return list;
  }, [paymentGroups, initialParentTitle]);

  const [kindOverride, setKindOverride] = useState<RecurringKind | null>(null);
  const [titleOverride, setTitleOverride] = useState<string | null>(null);
  const [parentOverride, setParentOverride] = useState<string | null>(null);
  const [amountOverride, setAmountOverride] = useState<string | null>(null);
  const [dayOverride, setDayOverride] = useState<string | null>(null);
  const [freqOverride, setFreqOverride] = useState<RecurringFrequency | null>(null);
  const [weekdayOverride, setWeekdayOverride] = useState<number | null>(null);
  const [nthOverride, setNthOverride] = useState<number | null>(null);
  const [installmentsOverride, setInstallmentsOverride] = useState<string | null>(null);
  const [categoryOverride, setCategoryOverride] = useState<ExpenseCategoryId | null>(null);

  const kind: RecurringKind =
    kindOverride ?? (editingItem?.kind === 'income' ? 'income' : 'expense');
  const isIncome = kind === 'income';
  const title = titleOverride ?? (editingItem ? editingItem.title : '');
  const parentTitle = parentOverride ?? initialParentTitle;
  const amountRaw =
    amountOverride ?? (editingItem ? formatMoneyEditable(editingItem.amount) : '');
  const dayRaw = dayOverride ?? String(editingItem ? editingItem.dayOfMonth : defaultDay);
  const frequency: RecurringFrequency =
    freqOverride ??
    (editingItem?.frequency === 'weekly'
      ? 'weekly'
      : editingItem?.frequency === 'monthly_nth_weekday'
      ? 'monthly_nth_weekday'
      : 'monthly');
  const dayOfWeek =
    weekdayOverride ?? (editingItem?.dayOfWeek ?? getTodayDate().getDay());
  const nthOfMonth = nthOverride ?? (editingItem?.nthOfMonth ?? 1);
  const installmentsRaw =
    installmentsOverride ??
    (editingItem?.totalInstallments ? String(editingItem.totalInstallments) : '');
  const parsedInstallments = Math.min(
    60,
    Math.max(0, Number(installmentsRaw.replace(/[^0-9]/g, '')) || 0)
  );
  const defaultCategory: ExpenseCategoryId = categories.some((c) => c.id === 'fatura')
    ? 'fatura'
    : (categories[0]?.id ?? 'diger');
  const category = categoryOverride ?? (editingItem ? editingItem.category : defaultCategory);

  const clearOverrides = () => {
    setKindOverride(null);
    setTitleOverride(null);
    setParentOverride(null);
    setAmountOverride(null);
    setDayOverride(null);
    setFreqOverride(null);
    setWeekdayOverride(null);
    setNthOverride(null);
    setInstallmentsOverride(null);
    setCategoryOverride(null);
  };

  const handleClose = () => {
    clearOverrides();
    onClose();
  };

  const parsedAmount = parseMoneyInput(amountRaw);
  const canSubmit = title.trim().length > 0 && (editingOwnsChildren || parsedAmount > 0);

  const handleSave = () => {
    const trimmed = title.trim();
    const amount = parsedAmount;
    const dayOfMonth = Math.min(31, Math.max(1, Number(dayRaw.replace(/[^0-9]/g, '')) || 1));
    const totalInstallments = parsedInstallments > 0 ? parsedInstallments : undefined;
    if (!trimmed) return;
    if (!editingOwnsChildren && amount <= 0) return;

    const payload = {
      title: trimmed,
      amount,
      kind,
      dayOfMonth,
      frequency,
      dayOfWeek:
        frequency === 'weekly' || frequency === 'monthly_nth_weekday'
          ? dayOfWeek
          : undefined,
      nthOfMonth: frequency === 'monthly_nth_weekday' ? nthOfMonth : undefined,
      totalInstallments,
      category: isIncome ? 'diger' : category,
      parentTitle:
        editingOwnsChildren || isIncome ? undefined : parentTitle.trim() || undefined,
    };

    if (editingItem && onUpdate) {
      onUpdate({ id: editingItem.id, ...payload });
    } else {
      onSubmit(payload);
    }
    clearOverrides();
    onClose();
  };

  const handleDelete = () => {
    if (!editingItem || !onDelete) return;
    onDelete(editingItem.id);
    clearOverrides();
    onClose();
  };

  const accentColor = isIncome ? palette.emerald : palette.blue;

  return (
    <>
      <View style={styles.header}>
        <Text style={[styles.title, { color: palette.ink }]}>
          {editingItem ? 'Düzenli Kaydı Düzenle' : 'Düzenli Ödeme / Gelir'}
        </Text>
        <Pressable
          onPress={handleClose}
          style={[styles.closeBtn, { backgroundColor: palette.surfaceSoft }]}
        >
          <Ionicons name="close" size={18} color={palette.muted} />
        </Pressable>
      </View>

      {/* Compact Gider / Gelir Switch */}
      {!editingOwnsChildren && (
        <View style={styles.kindRow}>
          <Pressable
            onPress={() => setKindOverride('expense')}
            style={[
              styles.kindPill,
              {
                backgroundColor: !isIncome ? palette.blue : palette.surfaceSoft,
              },
            ]}
          >
            <Ionicons
              name="arrow-up-circle-outline"
              size={14}
              color={!isIncome ? '#FFFFFF' : palette.inkSecondary}
            />
            <Text
              style={[
                styles.kindPillText,
                { color: !isIncome ? '#FFFFFF' : palette.inkSecondary },
              ]}
            >
              Düzenli Gider
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setKindOverride('income')}
            style={[
              styles.kindPill,
              {
                backgroundColor: isIncome ? palette.emerald : palette.surfaceSoft,
              },
            ]}
          >
            <Ionicons
              name="arrow-down-circle-outline"
              size={14}
              color={isIncome ? '#FFFFFF' : palette.inkSecondary}
            />
            <Text
              style={[
                styles.kindPillText,
                { color: isIncome ? '#FFFFFF' : palette.inkSecondary },
              ]}
            >
              Düzenli Gelir
            </Text>
          </Pressable>
        </View>
      )}

      {/* Top Priority Fields: Name + Amount */}
      <View style={styles.row}>
        <View style={{ flex: 1.45 }}>
          <Text style={[styles.label, { color: palette.inkSecondary }]}>
            {isIncome ? 'Gelir / Alacak Adı' : 'Ödeme / Abonelik Adı'}
          </Text>
          <TextInput
            value={title}
            onChangeText={setTitleOverride}
            placeholder={
              isIncome
                ? 'Örn: Maaş, Kira Geliri, Burs'
                : 'Örn: Kira, Telefon Taksiti, Spotify'
            }
            placeholderTextColor={palette.mutedLight}
            style={[
              styles.input,
              {
                backgroundColor: palette.surfaceTint,
                borderColor: palette.border,
                color: palette.ink,
              },
            ]}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.label, { color: palette.inkSecondary }]}>
            Tutar ({currencySymbol})
          </Text>
          <TextInput
            value={amountRaw}
            onChangeText={(t) => setAmountOverride(sanitizeMoneyInput(t))}
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor={palette.mutedLight}
            style={[
              styles.input,
              {
                backgroundColor: palette.surfaceTint,
                borderColor: palette.border,
                color: accentColor,
                fontFamily: FONTS.bodyBold,
              },
            ]}
          />
        </View>
      </View>

      {/* Single Clean "Ne Zaman?" Schedule Row (Ayın Günü / Haftalık / Ayın Haftası e.g. 3. Pazartesi) */}
      {!editingOwnsChildren && (
        <View style={styles.sectionBlock}>
          <Text style={[styles.label, { color: palette.inkSecondary }]}>Tekrar Zamanı</Text>
          <View style={styles.modePillRow}>
            {SCHEDULE_MODES.map((m) => {
              const active = frequency === m.id;
              return (
                <Pressable
                  key={m.id}
                  onPress={() => setFreqOverride(m.id)}
                  style={[
                    styles.modePill,
                    {
                      backgroundColor: active ? accentColor : palette.surfaceSoft,
                      borderColor: active ? accentColor : palette.borderSoft,
                    },
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.modePillText,
                      { color: active ? '#FFFFFF' : palette.inkSecondary },
                    ]}
                  >
                    {m.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {frequency === 'monthly' && (
            <View style={{ gap: 6 }}>
              <View style={styles.inlineDayRow}>
                <Text style={[styles.inlineDayHint, { color: palette.muted }]}>
                  Her ayın kaçıncı günü? (1-31)
                </Text>
                <TextInput
                  value={dayRaw}
                  onChangeText={(txt) => {
                    const digits = txt.replace(/[^0-9]/g, '').slice(0, 2);
                    if (!digits) {
                      setDayOverride('');
                      return;
                    }
                    const num = parseInt(digits, 10);
                    setDayOverride(String(Math.min(31, Math.max(1, num))));
                  }}
                  maxLength={2}
                  keyboardType="number-pad"
                  placeholder="15"
                  placeholderTextColor={palette.mutedLight}
                  style={[
                    styles.inlineDayInput,
                    {
                      backgroundColor: palette.surfaceTint,
                      borderColor: palette.border,
                      color: palette.ink,
                    },
                  ]}
                />
              </View>
              {Number(dayRaw) >= 29 && (
                <Text style={[styles.installmentPreview, { color: palette.muted }]}>
                  Kısa aylarda (Şubat 28/29, Nisan 30 vb.) ayın son gününe otomatik ayarlanır.
                </Text>
              )}
            </View>
          )}

          {frequency === 'monthly_nth_weekday' && (
            <View style={styles.nthRow}>
              {NTH_OPTIONS.map((opt) => {
                const active = nthOfMonth === opt.value;
                return (
                  <Pressable
                    key={opt.value}
                    onPress={() => setNthOverride(opt.value)}
                    style={[
                      styles.nthChip,
                      {
                        backgroundColor: active ? accentColor : palette.surface,
                        borderColor: active ? accentColor : palette.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.nthChipText,
                        { color: active ? '#FFFFFF' : palette.inkSecondary },
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}

          {(frequency === 'weekly' || frequency === 'monthly_nth_weekday') && (
            <View style={styles.weekdayRow}>
              {WEEKDAY_CHIPS.map((w) => {
                const active = dayOfWeek === w.dayIndex;
                return (
                  <Pressable
                    key={w.dayIndex}
                    onPress={() => setWeekdayOverride(w.dayIndex)}
                    style={[
                      styles.weekdayChip,
                      {
                        backgroundColor: active ? accentColor : palette.surface,
                        borderColor: active ? accentColor : palette.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.weekdayChipText,
                        { color: active ? '#FFFFFF' : palette.inkSecondary },
                      ]}
                    >
                      {w.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      )}

      {/* Compact Duration / Installments */}
      {!editingOwnsChildren && (
        <View style={styles.sectionBlock}>
          <View style={styles.installmentHeader}>
            <Text style={[styles.label, { color: palette.inkSecondary, marginBottom: 0 }]}>
              Süre / Taksit
            </Text>
            <Text
              style={[
                styles.installmentPreview,
                { color: parsedInstallments > 0 ? accentColor : palette.muted },
              ]}
            >
              {getInstallmentEndPreviewTR(frequency, parsedInstallments, getTodayDate())}
            </Text>
          </View>
          <View style={styles.installmentRow}>
            {INSTALLMENT_PRESETS.map((preset) => {
              const active = parsedInstallments === preset;
              return (
                <Pressable
                  key={`inst_${preset}`}
                  onPress={() => setInstallmentsOverride(preset === 0 ? '' : String(preset))}
                  style={[
                    styles.instChip,
                    {
                      backgroundColor: active ? accentColor : palette.surface,
                      borderColor: active ? accentColor : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.instChipText,
                      { color: active ? '#FFFFFF' : palette.inkSecondary },
                    ]}
                  >
                    {preset === 0 ? 'Süresiz' : `${preset}`}
                  </Text>
                </Pressable>
              );
            })}
            <TextInput
              value={installmentsRaw}
              onChangeText={(txt) => {
                const digits = txt.replace(/[^0-9]/g, '').slice(0, 2);
                setInstallmentsOverride(digits ? String(Math.min(60, Number(digits))) : '');
              }}
              keyboardType="number-pad"
              placeholder="Özel"
              placeholderTextColor={palette.mutedLight}
              style={[
                styles.instInput,
                {
                  backgroundColor: palette.surfaceTint,
                  borderColor: parsedInstallments > 0 ? accentColor : palette.border,
                  color: palette.ink,
                },
              ]}
            />
          </View>
        </View>
      )}

      {/* Single-Row Horizontal Category Strip (only for expenses — keeps modal airy & clean!) */}
      {!isIncome && (
        <View style={styles.sectionBlock}>
          <Text style={[styles.label, { color: palette.inkSecondary }]}>Kategori</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.horizontalChips}
          >
            {categories.map((cat) => {
              const selected = cat.id === category;
              return (
                <Pressable
                  key={cat.id}
                  onPress={() => setCategoryOverride(cat.id)}
                  style={[
                    styles.catChip,
                    {
                      backgroundColor: selected ? palette.blue : palette.surface,
                      borderColor: selected ? palette.blue : palette.border,
                    },
                  ]}
                >
                  <Ionicons
                    name={cat.icon}
                    size={14}
                    color={selected ? '#FFFFFF' : palette.blue}
                  />
                  <Text
                    style={[
                      styles.catLabel,
                      { color: selected ? '#FFFFFF' : palette.inkSecondary },
                    ]}
                  >
                    {cat.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}

      {/* Optional Parent Payment Group (only shown when user has groups configured & expense mode) */}
      {!editingOwnsChildren && !isIncome && availableGroups.length > 0 && (
        <View style={styles.sectionBlock}>
          <Text style={[styles.label, { color: palette.inkSecondary }]}>
            Üst Grup (İsteğe Bağlı)
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.horizontalChips}
          >
            <Pressable
              onPress={() => setParentOverride('')}
              style={[
                styles.parentChip,
                {
                  backgroundColor: !parentTitle.trim() ? palette.blue : palette.surface,
                  borderColor: !parentTitle.trim() ? palette.blue : palette.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.parentChipText,
                  { color: !parentTitle.trim() ? '#FFFFFF' : palette.inkSecondary },
                ]}
              >
                Tekil
              </Text>
            </Pressable>
            {availableGroups.map((group) => {
              const active = parentTitle.trim().toLowerCase() === group.toLowerCase();
              return (
                <Pressable
                  key={group}
                  onPress={() => setParentOverride(group)}
                  style={[
                    styles.parentChip,
                    {
                      backgroundColor: active ? palette.blue : palette.surface,
                      borderColor: active ? palette.blue : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.parentChipText,
                      { color: active ? '#FFFFFF' : palette.inkSecondary },
                    ]}
                  >
                    {group}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}

      <View style={styles.actionRow}>
        {editingItem && onDelete && (
          <Pressable
            onPress={handleDelete}
            style={({ pressed }) => [
              styles.deleteBtn,
              {
                backgroundColor: palette.roseSoft,
                borderColor: palette.rose,
              },
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="trash-outline" size={16} color={palette.rose} />
            <Text style={[styles.deleteBtnText, { color: palette.rose }]}>Sil</Text>
          </Pressable>
        )}
        <Pressable
          onPress={handleSave}
          disabled={!canSubmit}
          style={({ pressed }) => [
            styles.submitBtn,
            { backgroundColor: accentColor, flex: 1, opacity: canSubmit ? 1 : 0.45 },
            pressed && canSubmit && styles.pressed,
          ]}
        >
          <Text style={styles.submitText}>
            {editingItem
              ? 'Güncelle'
              : isIncome
              ? 'Düzenli Gelir Ekle'
              : 'Düzenli Ödeme Ekle'}
          </Text>
        </Pressable>
      </View>
    </>
  );
}

export const AddRecurringModal = React.memo(function AddRecurringModal({
  visible,
  onClose,
  ...rest
}: AddRecurringModalProps) {
  return (
    <SoftSheetModal visible={visible} onClose={onClose} deferHeavyContent>
      <AddRecurringModalContent onClose={onClose} {...rest} />
    </SoftSheetModal>
  );
});

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  title: {
    fontSize: 17.5,
    fontFamily: FONTS.displayBold,
    includeFontPadding: false,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kindRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  kindPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 13,
  },
  kindPillText: {
    fontSize: 12.5,
    fontFamily: FONTS.bodyBold,
    includeFontPadding: false,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },
  sectionBlock: {
    marginBottom: 11,
    gap: 7,
  },
  label: {
    fontSize: 12,
    fontFamily: FONTS.bodySemiBold,
    marginBottom: 5,
  },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  modePillRow: {
    flexDirection: 'row',
    gap: 6,
  },
  modePill: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modePillText: {
    fontSize: 11.5,
    fontFamily: FONTS.bodyBold,
    includeFontPadding: false,
  },
  inlineDayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  inlineDayHint: {
    fontSize: 12,
    fontFamily: FONTS.bodyMedium,
    flex: 1,
  },
  inlineDayInput: {
    width: 68,
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 10,
    paddingVertical: 7,
    textAlign: 'center',
    fontSize: 14,
    fontFamily: FONTS.displayBold,
    fontVariant: ['tabular-nums'],
  },
  nthRow: {
    flexDirection: 'row',
    gap: 6,
  },
  nthChip: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nthChipText: {
    fontSize: 11.5,
    fontFamily: FONTS.bodyBold,
    includeFontPadding: false,
  },
  weekdayRow: {
    flexDirection: 'row',
    gap: 5,
  },
  weekdayChip: {
    flex: 1,
    paddingVertical: 7.5,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekdayChipText: {
    fontSize: 11,
    fontFamily: FONTS.bodyBold,
    includeFontPadding: false,
  },
  installmentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  installmentPreview: {
    fontSize: 11,
    fontFamily: FONTS.bodySemiBold,
    flexShrink: 1,
    textAlign: 'right',
  },
  installmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  instChip: {
    paddingHorizontal: 9,
    paddingVertical: 7.5,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  instChipText: {
    fontSize: 11.5,
    fontFamily: FONTS.bodyBold,
    includeFontPadding: false,
  },
  instInput: {
    flex: 1,
    minWidth: 48,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 6.5,
    textAlign: 'center',
    fontSize: 12,
    fontFamily: FONTS.bodyBold,
    fontVariant: ['tabular-nums'],
  },
  horizontalChips: {
    gap: 6,
    paddingVertical: 1,
  },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  catLabel: {
    fontSize: 12,
    fontFamily: FONTS.bodySemiBold,
  },
  parentChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
  },
  parentChipText: {
    fontSize: 12,
    fontFamily: FONTS.bodyBold,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 6,
  },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 15,
    paddingVertical: 13.5,
  },
  deleteBtnText: {
    fontSize: 14,
    fontFamily: FONTS.bodyBold,
  },
  submitBtn: {
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
  },
  submitText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontFamily: FONTS.bodyBold,
    width: '100%',
    textAlign: 'center',
    includeFontPadding: false,
  },
  pressed: {
    opacity: 0.88,
  },
});
