import React, { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { AppText as Text } from '@/components/AppText';
import Ionicons from '@expo/vector-icons/Ionicons';

import { SoftSegmentedControl } from '@/components/SoftSegmentedControl';
import { SoftSheetModal } from '@/components/SoftSheetModal';
import { useTheme } from '@/store/AppContext';
import { FONTS } from '@/theme/typography';
import type { HabitFrequency, HabitType } from '@/types/app';
import { triggerSoftLayout } from '@/utils/softMotion';

interface AddHabitModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (params: {
    title: string;
    type: HabitType;
    frequency: HabitFrequency;
    steps?: string[];
  }) => void;
}

const TYPE_OPTIONS: { id: HabitType; label: string }[] = [
  { id: 'habit', label: 'Alışkanlık' },
  { id: 'routine', label: 'Rutin Zinciri' },
];

const FREQ_OPTIONS: { id: HabitFrequency; label: string }[] = [
  { id: 'daily', label: 'Günlük' },
  { id: 'weekly', label: 'Haftalık' },
  { id: 'monthly', label: 'Aylık' },
];

function AddHabitModalInner({ visible, onClose, onSubmit }: AddHabitModalProps) {
  const { palette } = useTheme();
  const [type, setType] = useState<HabitType>('habit');
  const [frequency, setFrequency] = useState<HabitFrequency>('daily');
  const [title, setTitle] = useState('');
  const [stepsRaw, setStepsRaw] = useState('');

  const handleSave = () => {
    const trimmed = title.trim();
    if (!trimmed) return;
    const steps =
      type === 'routine'
        ? stepsRaw
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined;
    onSubmit({ title: trimmed, type, frequency, steps });
    setTitle('');
    setStepsRaw('');
    setType('habit');
    setFrequency('daily');
    onClose();
  };

  return (
    <SoftSheetModal visible={visible} onClose={onClose}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: palette.ink }]}>Yeni Alışkanlık / Rutin</Text>
        <Pressable
          onPress={onClose}
          style={[styles.closeBtn, { backgroundColor: palette.surfaceSoft }]}
        >
          <Ionicons name="close" size={18} color={palette.muted} />
        </Pressable>
      </View>

      {/* Type: Alışkanlık vs Rutin Zinciri (sliding pill + smooth field reveal) */}
      <SoftSegmentedControl
        options={TYPE_OPTIONS}
        value={type}
        onChange={(next) => {
          triggerSoftLayout(260);
          setType(next);
        }}
        fontSize={12.5}
        verticalPadding={8.5}
        style={styles.segmentWrap}
      />

      {/* Frequency: Günlük | Haftalık | Aylık (sliding pill + smooth hint reveal) */}
      <Text style={[styles.label, { color: palette.inkSecondary }]}>Tekrar Sıklığı</Text>
      <SoftSegmentedControl
        options={FREQ_OPTIONS}
        value={frequency}
        onChange={(next) => {
          triggerSoftLayout(240);
          setFrequency(next);
        }}
        fontSize={12.5}
        verticalPadding={8.5}
        style={styles.segmentWrap}
      />

      {frequency !== 'daily' && (
        <Text style={[styles.helperHint, { color: palette.muted }]}>
          {frequency === 'weekly'
            ? 'Bu hafta tamamlanana kadar listede kalır; tamamladığın günün zincirine ve takvimine eklenir.'
            : 'Bu ay tamamlanana kadar listede kalır; tamamladığın günün zincirine ve takvimine eklenir.'}
        </Text>
      )}

      <Text style={[styles.label, { color: palette.inkSecondary }]}>Adı</Text>
      <TextInput
        value={title}
        onChangeText={setTitle}
        placeholder={
          frequency === 'weekly'
            ? 'Örn: Haftalık Oda & Masa Düzeni'
            : frequency === 'monthly'
            ? 'Örn: Aylık Bütçe Gözden Geçirme'
            : type === 'routine'
            ? 'Örn: Akşam Rutini Zinciri'
            : 'Örn: 15 dk Meditasyon'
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

      {type === 'routine' && (
        <>
          <Text style={[styles.label, { color: palette.inkSecondary }]}>
            Rutin Adımları (virgülle ayır)
          </Text>
          <TextInput
            value={stepsRaw}
            onChangeText={setStepsRaw}
            placeholder="Telefonu bırak, Kitap oku, Esneme yap"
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
        </>
      )}

      <Pressable
        onPress={handleSave}
        style={({ pressed }) => [
          styles.submitBtn,
          { backgroundColor: palette.blue },
          pressed && styles.pressed,
        ]}
      >
        <Text style={styles.submitText}>Zincire Ekle</Text>
      </Pressable>
    </SoftSheetModal>
  );
}

export const AddHabitModal = React.memo(AddHabitModalInner);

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
    marginBottom: 12,
  },
  helperHint: {
    fontSize: 11.5,
    lineHeight: 16,
    marginBottom: 12,
    marginTop: -4,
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
    paddingVertical: 12,
    fontSize: 14,
    fontFamily: FONTS.bodyMedium,
    marginBottom: 12,
  },
  submitBtn: {
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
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
