import React, { startTransition, useEffect, useRef, useState } from 'react';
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
import { useTheme } from '@/store/AppContext';
import { FONTS } from '@/theme/typography';
import { EXPENSE_CATEGORIES, getCurrencyOption, type ExpenseCategoryId } from '@/types/app';

interface AddExpenseModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (params: {
    amount: number;
    title: string;
    category: ExpenseCategoryId;
    alsoRecurring: boolean;
  }) => void;
}

function AddExpenseModalInner({ visible, onClose, onSubmit }: AddExpenseModalProps) {
  const { palette, currency } = useTheme();
  const currencySymbol = getCurrencyOption(currency).symbol;
  const [amountRaw, setAmountRaw] = useState('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ExpenseCategoryId>('market');
  const [alsoRecurring, setAlsoRecurring] = useState(false);
  const [addedToast, setAddedToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const handleClose = () => {
    setAddedToast(null);
    onClose();
  };

  const handleSave = () => {
    const amount = Number(amountRaw.replace(/[^0-9.]/g, ''));
    const trimmed = title.trim();
    if (!amount || amount <= 0 || !trimmed) return;

    // 0ms instant multi-add: keep modal & keyboard open, clear inputs, show confirmation pill
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
    setAmountRaw('');
    setTitle('');
    setAlsoRecurring(false);
    setAddedToast(trimmed);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setAddedToast(null);
    }, 1250);

    const payload = { amount, title: trimmed, category, alsoRecurring };
    requestAnimationFrame(() => {
      startTransition(() => {
        onSubmit(payload);
      });
    });
  };

  return (
    <SoftSheetModal visible={visible} onClose={handleClose}>
      <View style={styles.header}>
          <Text style={[styles.title, { color: palette.ink }]}>Harcama Ekle</Text>
          <Pressable
            onPress={handleClose}
            style={[styles.closeBtn, { backgroundColor: palette.surfaceSoft }]}
          >
            <Ionicons name="close" size={18} color={palette.muted} />
          </Pressable>
        </View>

        <Text style={[styles.label, { color: palette.inkSecondary }]}>
          Ücret ({currencySymbol})
        </Text>
        <TextInput
          value={amountRaw}
          onChangeText={setAmountRaw}
          keyboardType="numeric"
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
          onChangeText={setTitle}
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
          {[0, 3, 6].map((startIdx) => (
            <View key={`cat_row_${startIdx}`} style={styles.categoryRow}>
              {EXPENSE_CATEGORIES.slice(startIdx, startIdx + 3).map((cat) => {
                const selected = cat.id === category;
                return (
                  <Pressable
                    key={cat.id}
                    onPress={() => setCategory(cat.id)}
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

        <View
          style={[
            styles.recurringRow,
            { backgroundColor: palette.surfaceTint, borderColor: palette.border },
          ]}
        >
          <Text style={[styles.recurringText, { color: palette.inkSecondary }]}>
            Takvime aylık düzenli ödeme olarak da ekle
          </Text>
          <Switch
            value={alsoRecurring}
            onValueChange={setAlsoRecurring}
            trackColor={{ false: palette.border, true: palette.blue }}
            thumbColor="#FFFFFF"
          />
        </View>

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
  recurringRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 14,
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
});
