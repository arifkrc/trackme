import React, { startTransition, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { AppText as Text } from '@/components/AppText';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';

import { SoftSegmentedControl } from '@/components/SoftSegmentedControl';
import { SoftSheetModal } from '@/components/SoftSheetModal';
import { useTheme } from '@/store/AppContext';
import { FONTS } from '@/theme/typography';
import { getCurrencyOption, type GoalPeriod } from '@/types/app';

interface AddGoalModalProps {
  visible: boolean;
  defaultPeriod: GoalPeriod;
  onClose: () => void;
  onSubmit: (params: { title: string; period: GoalPeriod; target: number; unit: string }) => void;
}

const PERIOD_OPTIONS: { id: GoalPeriod; label: string }[] = [
  { id: 'weekly', label: 'Haftalık' },
  { id: 'monthly', label: 'Aylık' },
  { id: 'yearly', label: 'Yıllık' },
];

function AddGoalModalInner({
  visible,
  defaultPeriod,
  onClose,
  onSubmit,
}: AddGoalModalProps) {
  const { palette, currency } = useTheme();
  const currencySymbol = getCurrencyOption(currency).symbol;
  const [periodOverride, setPeriodOverride] = useState<GoalPeriod | null>(null);
  const [title, setTitle] = useState('');
  const [target, setTarget] = useState('10');
  const [unit, setUnit] = useState('adet');
  const [addedToast, setAddedToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const period = periodOverride ?? defaultPeriod;

  const handleClose = () => {
    setPeriodOverride(null);
    setAddedToast(null);
    onClose();
  };

  const handleSave = () => {
    const trimmed = title.trim();
    const numTarget = Math.min(999_999_999, Math.max(1, Number(target.replace(/[^0-9]/g, '')) || 1));
    if (!trimmed) return;

    // Keep modal & keyboard open for effortless multi-goal entry
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
    setTitle('');
    setAddedToast(trimmed);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setAddedToast(null);
    }, 1250);

    const payload = {
      title: trimmed,
      period,
      target: numTarget,
      unit: unit.trim() || 'adet',
    };

    requestAnimationFrame(() => {
      startTransition(() => {
        onSubmit(payload);
      });
    });
  };

  return (
    <SoftSheetModal visible={visible} onClose={handleClose}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: palette.ink }]}>Yeni Hedef Ekle</Text>
        <Pressable
          onPress={handleClose}
          style={[styles.closeBtn, { backgroundColor: palette.surfaceSoft }]}
        >
          <Ionicons name="close" size={18} color={palette.muted} />
        </Pressable>
      </View>

      <SoftSegmentedControl
        options={PERIOD_OPTIONS}
        value={period}
        onChange={setPeriodOverride}
        fontSize={12}
        verticalPadding={8}
        style={styles.segmentWrap}
      />

      <Text style={[styles.label, { color: palette.inkSecondary }]}>Hedef Başlığı</Text>
      <TextInput
        value={title}
        onChangeText={setTitle}
        placeholder="Örn: Ayda 3 kitap bitir"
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
          <Text style={[styles.label, { color: palette.inkSecondary }]}>Hedef Sayı</Text>
          <TextInput
            value={target}
            onChangeText={setTarget}
            keyboardType="number-pad"
            placeholder="10"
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
        <View style={styles.flexOne}>
          <Text style={[styles.label, { color: palette.inkSecondary }]}>Birim</Text>
          <TextInput
            value={unit}
            onChangeText={setUnit}
            placeholder={`gün, kitap, ${currencySymbol}`}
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
        <Text style={styles.submitText}>Hedefi Kaydet</Text>
      </Pressable>
    </SoftSheetModal>
  );
}

export const AddGoalModal = React.memo(AddGoalModalInner);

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
  segmentWrap: {
    marginBottom: 14,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  flexOne: {
    flex: 1,
  },
  label: {
    fontSize: 12,
    fontFamily: FONTS.bodySemiBold,
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    marginBottom: 12,
  },
  submitBtn: {
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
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
