import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { AppText as Text } from '@/components/AppText';
import Ionicons from '@expo/vector-icons/Ionicons';

import { SoftSegmentedControl } from '@/components/SoftSegmentedControl';
import { SoftSheetModal } from '@/components/SoftSheetModal';
import { useAppSelector, useTheme } from '@/store/AppContext';
import { FONTS } from '@/theme/typography';
import {
  EXPENSE_CATEGORIES,
  getCurrencyOption,
  type ExpenseCategoryId,
  type RecurringFrequency,
} from '@/types/app';
import { getTodayDate } from '@/utils/dates';
import { getInstallmentEndPreviewTR } from '@/utils/recurring';

const INSTALLMENT_PRESETS = [0, 3, 6, 9, 12];

const REC_FREQ_OPTIONS: { id: RecurringFrequency; label: string }[] = [
  { id: 'monthly', label: 'Aylık' },
  { id: 'weekly', label: 'Haftalık' },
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
    dayOfMonth: number;
    frequency?: RecurringFrequency;
    dayOfWeek?: number;
    totalInstallments?: number;
    category: ExpenseCategoryId;
    parentTitle?: string;
  }) => void;
  onUpdate?: (params: {
    id: string;
    title: string;
    amount: number;
    dayOfMonth: number;
    frequency?: RecurringFrequency;
    dayOfWeek?: number;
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
  const [titleOverride, setTitleOverride] = useState<string | null>(null);
  const [parentOverride, setParentOverride] = useState<string | null>(null);
  const [amountOverride, setAmountOverride] = useState<string | null>(null);
  const [dayOverride, setDayOverride] = useState<string | null>(null);
  const [freqOverride, setFreqOverride] = useState<RecurringFrequency | null>(null);
  const [weekdayOverride, setWeekdayOverride] = useState<number | null>(null);
  const [installmentsOverride, setInstallmentsOverride] = useState<string | null>(null);
  const [categoryOverride, setCategoryOverride] = useState<ExpenseCategoryId | null>(null);

  const title = titleOverride ?? (editingItem ? editingItem.title : '');
  const parentTitle = parentOverride ?? initialParentTitle;
  const amountRaw = amountOverride ?? (editingItem ? String(editingItem.amount) : '');
  const dayRaw = dayOverride ?? String(editingItem ? editingItem.dayOfMonth : defaultDay);
  const frequency: RecurringFrequency =
    freqOverride ?? (editingItem?.frequency === 'weekly' ? 'weekly' : 'monthly');
  const dayOfWeek =
    weekdayOverride ?? (editingItem?.dayOfWeek ?? getTodayDate().getDay());
  const installmentsRaw =
    installmentsOverride ??
    (editingItem?.totalInstallments ? String(editingItem.totalInstallments) : '');
  const parsedInstallments = Math.min(
    60,
    Math.max(0, Number(installmentsRaw.replace(/[^0-9]/g, '')) || 0)
  );
  const category = categoryOverride ?? (editingItem ? editingItem.category : 'fatura');

  const clearOverrides = () => {
    setTitleOverride(null);
    setParentOverride(null);
    setAmountOverride(null);
    setDayOverride(null);
    setFreqOverride(null);
    setWeekdayOverride(null);
    setInstallmentsOverride(null);
    setCategoryOverride(null);
  };

  const handleClose = () => {
    clearOverrides();
    onClose();
  };

  const handleSave = () => {
    const trimmed = title.trim();
    const amount = Number(amountRaw.replace(/[^0-9.]/g, '')) || 0;
    const dayOfMonth = Math.min(31, Math.max(1, Number(dayRaw.replace(/[^0-9]/g, '')) || 1));
    const totalInstallments = parsedInstallments > 0 ? parsedInstallments : undefined;
    if (!trimmed) return;

    if (editingItem && onUpdate) {
      onUpdate({
        id: editingItem.id,
        title: trimmed,
        amount,
        dayOfMonth,
        frequency,
        dayOfWeek: frequency === 'weekly' ? dayOfWeek : undefined,
        totalInstallments,
        category,
        parentTitle: editingOwnsChildren ? undefined : parentTitle.trim() || undefined,
      });
    } else {
      onSubmit({
        title: trimmed,
        amount,
        dayOfMonth,
        frequency,
        dayOfWeek: frequency === 'weekly' ? dayOfWeek : undefined,
        totalInstallments,
        category,
        parentTitle: parentTitle.trim() || undefined,
      });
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

  return (
    <>
        <View style={styles.header}>
          <Text style={[styles.title, { color: palette.ink }]}>
            {editingItem ? 'Düzenli Ödemeyi Düzenle' : 'Düzenli Ödeme / Abonelik'}
          </Text>
          <Pressable
            onPress={handleClose}
            style={[styles.closeBtn, { backgroundColor: palette.surfaceSoft }]}
          >
            <Ionicons name="close" size={18} color={palette.muted} />
          </Pressable>
        </View>

        {!editingOwnsChildren && (
          <SoftSegmentedControl
            options={REC_FREQ_OPTIONS}
            value={frequency}
            onChange={setFreqOverride}
            fontSize={12.5}
            verticalPadding={8}
            style={styles.freqSegment}
          />
        )}

        {/* User-configured Parent Payment Groups (managed in Profil -> Görünüm & Ayarlar) */}
        {!editingOwnsChildren && (
          <View style={styles.parentBlock}>
            <Text style={[styles.label, { color: palette.inkSecondary }]}>
              Üst Ödeme Grubu
            </Text>
            {availableGroups.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.parentChips}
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
                  const active =
                    parentTitle.trim().toLowerCase() === group.toLowerCase();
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
            ) : (
              <Text style={[styles.groupHintText, { color: palette.muted }]}>
                Profil › Görünüm & Ayarlar&apos;dan üst ödeme grubu ekleyebilirsin.
              </Text>
            )}
          </View>
        )}

        <Text style={[styles.label, { color: palette.inkSecondary }]}>
          {editingOwnsChildren
            ? 'Ana Platform / Grup Adı'
            : parentTitle.trim()
            ? 'Alt Üyelik / Ödeme Adı'
            : 'Ödeme / Üyelik Adı'}
        </Text>
        <TextInput
          value={title}
          onChangeText={setTitleOverride}
          placeholder={
            editingOwnsChildren
              ? 'Örn: YouTube, Apple'
              : parentTitle.trim()
              ? 'Örn: Kanal Katıl, Aile Paketi...'
              : 'Örn: Kira, İnternet, Spotify'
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

        <View style={styles.row}>
          <View style={styles.flexOne}>
            <Text style={[styles.label, { color: palette.inkSecondary }]}>
              {editingOwnsChildren
                ? `Ana Üyelik Tutarı (${currencySymbol})`
                : `Tutar (${currencySymbol})`}
            </Text>
            <TextInput
              value={amountRaw}
              onChangeText={setAmountOverride}
              keyboardType="numeric"
              placeholder="0"
              placeholderTextColor={palette.mutedLight}
              style={[
                styles.input,
                {
                  backgroundColor: palette.surfaceTint,
                  borderColor: palette.border,
                  color: palette.blue,
                  fontFamily: FONTS.bodyBold,
                },
              ]}
            />
          </View>
          {frequency === 'monthly' && (
            <View style={styles.flexOne}>
              <Text style={[styles.label, { color: palette.inkSecondary }]}>
                Ayın Günü (1-31)
              </Text>
              <TextInput
                value={dayRaw}
                onChangeText={setDayOverride}
                keyboardType="number-pad"
                placeholder="15"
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
          )}
        </View>

        {frequency === 'weekly' && (
          <View style={styles.weekdayBlock}>
            <Text style={[styles.label, { color: palette.inkSecondary }]}>
              Haftanın Günü (Günü gelince ödendi işaretlersin)
            </Text>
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
                        backgroundColor: active ? palette.blue : palette.surface,
                        borderColor: active ? palette.blue : palette.border,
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
          </View>
        )}

        {/* Optional Duration / Installments (Süresiz = default subscription, or N months/weeks taksit!) */}
        {!editingOwnsChildren && (
          <View style={styles.installmentBlock}>
            <View style={styles.installmentHeader}>
              <Text style={[styles.label, { color: palette.inkSecondary, marginBottom: 0, marginTop: 0 }]}>
                Süre / Taksit Sayısı
              </Text>
              <Text style={[styles.installmentPreview, { color: parsedInstallments > 0 ? palette.blue : palette.muted }]}>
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
                        backgroundColor: active ? palette.blue : palette.surface,
                        borderColor: active ? palette.blue : palette.border,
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
                  if (!digits) {
                    setInstallmentsOverride('');
                    return;
                  }
                  setInstallmentsOverride(String(Math.min(60, Number(digits))));
                }}
                keyboardType="number-pad"
                placeholder="Özel"
                placeholderTextColor={palette.mutedLight}
                style={[
                  styles.instInput,
                  {
                    backgroundColor: palette.surfaceTint,
                    borderColor: parsedInstallments > 0 ? palette.blue : palette.border,
                    color: palette.ink,
                  },
                ]}
              />
            </View>
          </View>
        )}

        <Text style={[styles.label, { color: palette.inkSecondary }]}>Kategori</Text>
        <View style={styles.categoryRows}>
          {Array.from(
            { length: Math.ceil(categories.length / 3) },
            (_, rowIdx) => rowIdx * 3
          ).map((startIdx) => (
            <View key={`rec_cat_row_${startIdx}`} style={styles.categoryRow}>
              {categories.slice(startIdx, startIdx + 3).map((cat) => {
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
                      numberOfLines={1}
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
            </View>
          ))}
        </View>

        <View style={styles.actionRow}>
          {editingItem && onDelete && (
            <Pressable
              onPress={handleDelete}
              style={({ pressed }) => [
                styles.deleteActionBtn,
                { backgroundColor: palette.roseSoft, borderColor: palette.rose },
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="trash-outline" size={16} color={palette.rose} />
              <Text style={[styles.deleteActionText, { color: palette.rose }]}>Sil</Text>
            </Pressable>
          )}
          <Pressable
            onPress={handleSave}
            style={({ pressed }) => [
              styles.submitBtn,
              { backgroundColor: palette.blue },
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.submitText}>
              {editingItem ? 'Kaydet' : 'Takvime Ekle'}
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
    marginBottom: 14,
  },
  freqSegment: {
    marginBottom: 12,
  },
  weekdayBlock: {
    marginBottom: 12,
  },
  weekdayRow: {
    flexDirection: 'row',
    gap: 5,
  },
  weekdayChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekdayChipText: {
    fontSize: 11.5,
    fontFamily: FONTS.bodyBold,
    includeFontPadding: false,
  },
  installmentBlock: {
    marginTop: 4,
    marginBottom: 8,
    gap: 6,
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
    paddingVertical: 8,
    borderRadius: 11,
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
    minWidth: 50,
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 8,
    paddingVertical: 7,
    textAlign: 'center',
    fontSize: 12,
    fontFamily: FONTS.bodyBold,
    fontVariant: ['tabular-nums'],
  },
  title: {
    fontSize: 17.5,
    fontFamily: FONTS.displayBold,
    includeFontPadding: false,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 12,
    fontFamily: FONTS.bodySemiBold,
    marginBottom: 6,
    marginTop: 8,
  },
  input: {
    borderWidth: 1,
    borderRadius: 15,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  flexOne: {
    flex: 1,
  },
  categoryRows: {
    gap: 8,
    marginTop: 2,
  },
  categoryRow: {
    flexDirection: 'row',
    gap: 8,
  },
  catChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
  },
  catLabel: {
    fontSize: 12,
    fontFamily: FONTS.bodySemiBold,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  deleteActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 16,
    borderWidth: 1,
  },
  deleteActionText: {
    fontSize: 14,
    fontFamily: FONTS.bodyBold,
  },
  submitBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontFamily: FONTS.bodyBold,
    width: '100%',
    textAlign: 'center',
    includeFontPadding: false,
  },
  pressed: {
    opacity: 0.82,
  },
  parentBlock: {
    marginBottom: 4,
  },
  parentChips: {
    gap: 8,
    paddingVertical: 2,
  },
  parentChip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 99,
    borderWidth: 1,
  },
  parentChipText: {
    fontSize: 12.5,
    fontFamily: FONTS.bodyBold,
  },
  groupHintText: {
    fontSize: 11.5,
    lineHeight: 16,
  },
});
