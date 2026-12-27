import React, { startTransition, useEffect, useMemo, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { AppText as Text } from '@/components/AppText';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';

import { SoftSheetModal } from '@/components/SoftSheetModal';
import { useAppSelector, useTheme } from '@/store/AppContext';
import { FONTS } from '@/theme/typography';
import { EXPENSE_CATEGORIES, getCurrencyOption, type ExpenseCategoryId } from '@/types/app';
import {
  addDays,
  formatMoneyEditable,
  getTodayDate,
  parseMoneyInput,
  sanitizeMoneyInput,
  toDateKey,
} from '@/utils/dates';
import { getInstallmentEndPreviewTR } from '@/utils/recurring';

const EXPENSE_INSTALLMENT_PRESETS = [0, 3, 6, 9, 12];
const EXPENSE_DATE_OFFSETS = [
  { offset: 0, label: 'Bugün' },
  { offset: -1, label: 'Dün' },
  { offset: -2, label: '2 Gün Önce' },
] as const;

interface AddExpenseModalProps {
  visible: boolean;
  editingId?: string | null;
  onClose: () => void;
  onSubmit: (params: {
    amount: number;
    title: string;
    category: ExpenseCategoryId;
    date?: string;
    alsoRecurring: boolean;
    totalInstallments?: number;
  }) => void;
  onUpdate?: (params: {
    id: string;
    amount: number;
    title: string;
    category: ExpenseCategoryId;
  }) => void;
  onDelete?: (expenseId: string) => void;
}

function AddExpenseModalInner({
  visible,
  editingId,
  onClose,
  onSubmit,
  onUpdate,
  onDelete,
}: AddExpenseModalProps) {
  const { palette, currency } = useTheme();
  const expenses = useAppSelector((s) => s.state.expenses);
  const savedCategories = useAppSelector((s) => s.state.expenseCategories);
  const categories =
    savedCategories && savedCategories.length > 0 ? savedCategories : EXPENSE_CATEGORIES;
  const editingExpense = useMemo(
    () => (editingId ? expenses.find((e) => e.id === editingId) ?? null : null),
    [editingId, expenses]
  );

  const currencySymbol = getCurrencyOption(currency).symbol;
  const [amountOverride, setAmountOverride] = useState<string | null>(null);
  const [titleOverride, setTitleOverride] = useState<string | null>(null);
  const [categoryOverride, setCategoryOverride] = useState<ExpenseCategoryId | null>(null);
  const [dateOffset, setDateOffset] = useState<0 | -1 | -2>(0);
  const [alsoRecurring, setAlsoRecurring] = useState(false);
  const [installmentsRaw, setInstallmentsRaw] = useState('');
  const [addedToast, setAddedToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const parsedInstallments = Math.min(
    60,
    Math.max(0, Number(installmentsRaw.replace(/[^0-9]/g, '')) || 0)
  );

  const amountRaw =
    amountOverride ?? (editingExpense ? formatMoneyEditable(editingExpense.amount) : '');
  const title = titleOverride ?? (editingExpense ? editingExpense.title : '');
  const defaultCategory: ExpenseCategoryId = categories.some((c) => c.id === 'market')
    ? 'market'
    : (categories[0]?.id ?? 'diger');
  const category: ExpenseCategoryId =
    categoryOverride ?? (editingExpense ? editingExpense.category : defaultCategory);

  const clearOverrides = () => {
    setAmountOverride(null);
    setTitleOverride(null);
    setCategoryOverride(null);
    setDateOffset(0);
    setAlsoRecurring(false);
    setInstallmentsRaw('');
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const handleClose = () => {
    clearOverrides();
    setAddedToast(null);
    onClose();
  };

  const handleSave = () => {
    const amount = parseMoneyInput(amountRaw);
    const trimmed = title.trim();
    if (!amount || amount <= 0 || !trimmed) return;

    if (editingExpense && onUpdate) {
      onUpdate({
        id: editingExpense.id,
        amount,
        title: trimmed,
        category,
      });
      clearOverrides();
      onClose();
      return;
    }

    // 0ms instant multi-add: keep modal & keyboard open, clear inputs, show confirmation pill
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
    setAmountOverride('');
    setTitleOverride('');
    setAlsoRecurring(false);
    setInstallmentsRaw('');
    setAddedToast(trimmed);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setAddedToast(null);
    }, 1250);

    const targetDateKey = toDateKey(addDays(getTodayDate(), dateOffset));
    const payload = {
      amount,
      title: trimmed,
      category,
      date: targetDateKey,
      alsoRecurring,
      totalInstallments:
        alsoRecurring && parsedInstallments > 0 ? parsedInstallments : undefined,
    };
    requestAnimationFrame(() => {
      startTransition(() => {
        onSubmit(payload);
      });
    });
  };

  const handleDelete = () => {
    if (!editingExpense || !onDelete) return;
    onDelete(editingExpense.id);
    clearOverrides();
    onClose();
  };

  return (
    <SoftSheetModal visible={visible} onClose={handleClose}>
      <View style={styles.header}>
          <Text style={[styles.title, { color: palette.ink }]}>
            {editingExpense ? 'Harcamayı Düzenle' : 'Harcama Ekle'}
          </Text>
          <Pressable
            onPress={handleClose}
            style={[styles.closeBtn, { backgroundColor: palette.surfaceSoft }]}
          >
            <Ionicons name="close" size={18} color={palette.muted} />
          </Pressable>
        </View>

        {!editingExpense && (
          <View style={styles.dateRow}>
            {EXPENSE_DATE_OFFSETS.map((item) => {
              const active = dateOffset === item.offset;
              return (
                <Pressable
                  key={item.offset}
                  onPress={() => setDateOffset(item.offset)}
                  style={[
                    styles.dateChip,
                    {
                      backgroundColor: active ? palette.blue : palette.surfaceSoft,
                      borderColor: active ? palette.blue : palette.borderSoft,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.dateChipText,
                      { color: active ? '#FFFFFF' : palette.inkSecondary },
                    ]}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}

        <Text style={[styles.label, { color: palette.inkSecondary }]}>
          Ücret ({currencySymbol})
        </Text>
        <TextInput
          value={amountRaw}
          onChangeText={(t) => setAmountOverride(sanitizeMoneyInput(t))}
          keyboardType="decimal-pad"
          placeholder="0"
          placeholderTextColor={palette.mutedLight}
          style={[
            styles.amountInput,
            {
              backgroundColor: palette.surfaceTint,
              borderColor: palette.border,
              color: palette.blue,
            },
          ]}
        />

        <Text style={[styles.label, { color: palette.inkSecondary }]}>
          Ne aldın / Açıklama
        </Text>
        <TextInput
          value={title}
          onChangeText={setTitleOverride}
          placeholder="Örn: Kahve, Market, Kulaklık..."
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

        <Text style={[styles.label, { color: palette.inkSecondary }]}>Kategori</Text>
        <View style={styles.categoryRows}>
          {Array.from(
            { length: Math.ceil(categories.length / 3) },
            (_, rowIdx) => rowIdx * 3
          ).map((startIdx) => (
            <View key={`cat_row_${startIdx}`} style={styles.categoryRow}>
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

        {!editingExpense && (
          <View style={styles.recurringBlock}>
            <View
              style={[
                styles.recurringRow,
                { backgroundColor: palette.surfaceTint, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.recurringText, { color: palette.inkSecondary }]}>
                Takvime aylık düzenli ödeme / taksit olarak ekle
              </Text>
              <Switch
                value={alsoRecurring}
                onValueChange={setAlsoRecurring}
                trackColor={{ false: palette.border, true: palette.blue }}
                thumbColor="#FFFFFF"
              />
            </View>

            {alsoRecurring && (
              <View style={styles.instWrap}>
                <View style={styles.instHeader}>
                  <Text style={[styles.instLabel, { color: palette.inkSecondary }]}>
                    Taksit / Süre
                  </Text>
                  <Text
                    style={[
                      styles.instPreview,
                      { color: parsedInstallments > 0 ? palette.blue : palette.muted },
                    ]}
                  >
                    {getInstallmentEndPreviewTR('monthly', parsedInstallments, getTodayDate())}
                  </Text>
                </View>
                <View style={styles.instRow}>
                  {EXPENSE_INSTALLMENT_PRESETS.map((preset) => {
                    const active = parsedInstallments === preset;
                    return (
                      <Pressable
                        key={`exp_inst_${preset}`}
                        onPress={() =>
                          setInstallmentsRaw(preset === 0 ? '' : String(preset))
                        }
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
                      const d = txt.replace(/[^0-9]/g, '').slice(0, 2);
                      setInstallmentsRaw(d ? String(Math.min(60, Number(d))) : '');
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
          </View>
        )}

        {addedToast !== null && (
          <Animated.View
            entering={FadeInUp.duration(180)}
            exiting={FadeOutUp.duration(180)}
            style={[
              styles.toastPill,
              {
                backgroundColor: palette.emeraldBg,
                borderColor: palette.emeraldBorder,
              },
            ]}
          >
            <Ionicons name="checkmark-circle" size={15} color={palette.emerald} />
            <Text numberOfLines={1} style={[styles.toastText, { color: palette.emerald }]}>
              “{addedToast}” eklendi
            </Text>
          </Animated.View>
        )}

        {editingExpense ? (
          <View style={styles.editActionRow}>
            <Pressable
              onPress={handleDelete}
              style={({ pressed }) => [
                styles.deleteExpBtn,
                {
                  backgroundColor: palette.roseSoft,
                  borderColor: palette.rose,
                },
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="trash-outline" size={16} color={palette.rose} />
              <Text style={[styles.deleteExpText, { color: palette.rose }]}>Sil</Text>
            </Pressable>
            <Pressable
              onPress={handleSave}
              style={({ pressed }) => [
                styles.submitBtn,
                { flex: 1, backgroundColor: palette.blue },
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.submitText}>Güncelle</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable
            onPress={handleSave}
            style={({ pressed }) => [
              styles.submitBtn,
              { backgroundColor: palette.blue },
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.submitText}>Harcamayı Kaydet</Text>
          </Pressable>
        )}
    </SoftSheetModal>
  );
}

export const AddExpenseModal = React.memo(AddExpenseModalInner);

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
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
  label: {
    fontSize: 12,
    fontFamily: FONTS.bodySemiBold,
    marginBottom: 6,
  },
  amountInput: {
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 26,
    fontFamily: FONTS.pageTitleHeavy,
    marginBottom: 12,
    fontVariant: ['tabular-nums'],
  },
  input: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    marginBottom: 14,
  },
  categoryRows: {
    gap: 8,
    marginBottom: 14,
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
    gap: 4,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 14,
    borderWidth: 1,
  },
  catLabel: {
    fontSize: 11.5,
    fontFamily: FONTS.bodySemiBold,
    flexShrink: 1,
  },
  recurringBlock: {
    marginBottom: 14,
    gap: 8,
  },
  recurringRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  instWrap: {
    gap: 6,
  },
  instHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  instLabel: {
    fontSize: 11.5,
    fontFamily: FONTS.bodySemiBold,
  },
  instPreview: {
    fontSize: 11,
    fontFamily: FONTS.bodySemiBold,
    flexShrink: 1,
    textAlign: 'right',
  },
  instRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  instChip: {
    paddingHorizontal: 9,
    paddingVertical: 7,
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
    paddingVertical: 6,
    textAlign: 'center',
    fontSize: 12,
    fontFamily: FONTS.bodyBold,
    fontVariant: ['tabular-nums'],
  },
  recurringText: {
    flex: 1,
    fontSize: 12,
    fontFamily: FONTS.bodySemiBold,
  },
  submitBtn: {
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
  },
  toastPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginBottom: 8,
  },
  toastText: {
    fontSize: 12.5,
    fontFamily: FONTS.bodyBold,
    includeFontPadding: false,
    flexShrink: 1,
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
    opacity: 0.88,
  },
  editActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  deleteExpBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  deleteExpText: {
    fontSize: 14,
    fontFamily: FONTS.bodyBold,
    includeFontPadding: false,
  },
  dateRow: {
    flexDirection: 'row',
    gap: 7,
    marginBottom: 12,
  },
  dateChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 7,
    borderRadius: 11,
    borderWidth: 1,
  },
  dateChipText: {
    fontSize: 12,
    fontFamily: FONTS.bodySemiBold,
  },
});
