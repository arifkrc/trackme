import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { SoftSheetModal } from '@/components/SoftSheetModal';
import { useAppStore } from '@/store/AppContext';
import type { GoalPeriod } from '@/types/app';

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

export function AddGoalModal({
  visible,
  defaultPeriod,
  onClose,
  onSubmit,
}: AddGoalModalProps) {
  const { palette } = useAppStore();
  const [periodOverride, setPeriodOverride] = useState<GoalPeriod | null>(null);
  const [title, setTitle] = useState('');
  const [target, setTarget] = useState('10');
  const [unit, setUnit] = useState('adet');

  const period = periodOverride ?? defaultPeriod;

  const handleClose = () => {
    setPeriodOverride(null);
    onClose();
  };

  const handleSave = () => {
    const trimmed = title.trim();
    const numTarget = Number(target.replace(/[^0-9]/g, '')) || 1;
    if (!trimmed) return;
    onSubmit({ title: trimmed, period, target: numTarget, unit: unit.trim() || 'adet' });
    setTitle('');
    setTarget('10');
    setUnit('adet');
    setPeriodOverride(null);
    onClose();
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

      <View style={[styles.segmentRow, { backgroundColor: palette.surfaceSoft }]}>
        {PERIOD_OPTIONS.map((opt) => (
          <Pressable
            key={opt.id}
            onPress={() => setPeriodOverride(opt.id)}
            style={[
              styles.segmentBtn,
              period === opt.id && { backgroundColor: palette.surface },
            ]}
          >
            <Text
              style={[
                styles.segmentText,
                { color: period === opt.id ? palette.blue : palette.muted },
              ]}
            >
              {opt.label}
            </Text>
          </Pressable>
        ))}
      </View>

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
            placeholder="gün, kitap, ₺"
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
    gap: 4,
    marginBottom: 14,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 12,
    alignItems: 'center',
  },
  segmentText: {
    fontSize: 12,
    fontWeight: '600',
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
    fontWeight: '600',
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
  submitText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.88,
  },
});
