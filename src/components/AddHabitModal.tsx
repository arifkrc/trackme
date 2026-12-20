import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { SoftSheetModal } from '@/components/SoftSheetModal';
import { useAppStore } from '@/store/AppContext';
import type { HabitFrequency, HabitType } from '@/types/app';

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

const FREQ_OPTIONS: { id: HabitFrequency; label: string }[] = [
  { id: 'daily', label: 'Günlük' },
  { id: 'weekly', label: 'Haftalık' },
  { id: 'monthly', label: 'Aylık' },
];

export function AddHabitModal({ visible, onClose, onSubmit }: AddHabitModalProps) {
  const { palette } = useAppStore();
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

      {/* Type: Alışkanlık vs Rutin Zinciri */}
      <View style={[styles.segmentRow, { backgroundColor: palette.surfaceSoft }]}>
        <Pressable
          onPress={() => setType('habit')}
          style={[
            styles.segmentBtn,
            type === 'habit' && { backgroundColor: palette.surface },
          ]}
        >
          <Text
            style={[
              styles.segmentText,
              { color: type === 'habit' ? palette.blue : palette.muted },
            ]}
          >
            Alışkanlık
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setType('routine')}
          style={[
            styles.segmentBtn,
            type === 'routine' && { backgroundColor: palette.surface },
          ]}
        >
          <Text
            style={[
              styles.segmentText,
              { color: type === 'routine' ? palette.blue : palette.muted },
            ]}
          >
            Rutin Zinciri
          </Text>
        </Pressable>
      </View>

      {/* Frequency: Günlük | Haftalık | Aylık */}
      <Text style={[styles.label, { color: palette.inkSecondary }]}>Tekrar Sıklığı</Text>
      <View style={[styles.segmentRow, { backgroundColor: palette.surfaceSoft }]}>
        {FREQ_OPTIONS.map((opt) => (
          <Pressable
            key={opt.id}
            onPress={() => setFrequency(opt.id)}
            style={[
              styles.segmentBtn,
              frequency === opt.id && { backgroundColor: palette.surface },
            ]}
          >
            <Text
              style={[
                styles.segmentText,
                { color: frequency === opt.id ? palette.blue : palette.muted },
              ]}
            >
              {opt.label}
            </Text>
          </Pressable>
        ))}
      </View>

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

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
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
    borderRadius: 16,
    padding: 4,
    gap: 5,
    marginBottom: 12,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 8.5,
    borderRadius: 12,
    alignItems: 'center',
  },
  segmentText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  helperHint: {
    fontSize: 11.5,
    lineHeight: 16,
    marginBottom: 12,
    marginTop: -4,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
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
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.88,
  },
});
