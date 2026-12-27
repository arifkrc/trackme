import React, { startTransition, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { AppText as Text } from '@/components/AppText';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';

import { SoftSegmentedControl } from '@/components/SoftSegmentedControl';
import { SoftSheetModal } from '@/components/SoftSheetModal';
import { useAppSelector, useTheme } from '@/store/AppContext';
import { FONTS } from '@/theme/typography';
import type { HabitFrequency, HabitType } from '@/types/app';

interface AddHabitModalProps {
  visible: boolean;
  editingId?: string | null;
  onClose: () => void;
  onSubmit: (params: {
    title: string;
    type: HabitType;
    frequency: HabitFrequency;
    intervalDays?: number;
    backfillPast?: boolean;
    steps?: string[];
  }) => void;
  onUpdate?: (params: {
    id: string;
    title: string;
    type: HabitType;
    frequency: HabitFrequency;
    intervalDays?: number;
    steps?: string[];
  }) => void;
  onDelete?: (habitId: string) => void;
}

const FREQ_OPTIONS: { id: HabitFrequency; label: string }[] = [
  { id: 'daily', label: 'Günlük' },
  { id: 'weekly', label: 'Haftalık' },
  { id: 'monthly', label: 'Aylık' },
];

function AddHabitModalInner({
  visible,
  editingId,
  onClose,
  onSubmit,
  onUpdate,
  onDelete,
}: AddHabitModalProps) {
  const { palette } = useTheme();
  const habits = useAppSelector((s) => s.state.habits);
  const editingHabit = useMemo(
    () => (editingId ? habits.find((h) => h.id === editingId) ?? null : null),
    [editingId, habits]
  );

  const [freqOverride, setFreqOverride] = useState<HabitFrequency | null>(null);
  const [intervalOverride, setIntervalOverride] = useState<string | null>(null);
  const [titleOverride, setTitleOverride] = useState<string | null>(null);
  const [stepsOverride, setStepsOverride] = useState<string | null>(null);
  const [stepsExpandedOverride, setStepsExpandedOverride] = useState<boolean | null>(null);
  const [backfillPast, setBackfillPast] = useState(false);
  const [addedToast, setAddedToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const frequency: HabitFrequency =
    freqOverride ?? (editingHabit?.frequency ?? 'daily');
  const intervalRaw =
    intervalOverride ?? String(editingHabit?.intervalDays ?? 1);
  const title = titleOverride ?? (editingHabit ? editingHabit.title : '');
  const stepsRaw =
    stepsOverride ??
    (editingHabit?.steps ? editingHabit.steps.join(', ') : '');
  const showStepsField =
    stepsExpandedOverride ??
    Boolean(editingHabit?.steps && editingHabit.steps.length > 0);

  const clearOverrides = () => {
    setFreqOverride(null);
    setIntervalOverride(null);
    setTitleOverride(null);
    setStepsOverride(null);
    setStepsExpandedOverride(null);
    setBackfillPast(false);
  };

  const handleClose = () => {
    clearOverrides();
    setAddedToast(null);
    onClose();
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const parsedInterval = Math.max(1, Math.min(365, parseInt(intervalRaw, 10) || 1));

  const stepInterval = (delta: number) => {
    const next = Math.max(1, Math.min(365, parsedInterval + delta));
    setIntervalOverride(String(next));
  };

  const handleIntervalChange = (txt: string) => {
    const digits = txt.replace(/\D/g, '').slice(0, 3);
    if (!digits) {
      setIntervalOverride('');
      return;
    }
    const num = parseInt(digits, 10);
    setIntervalOverride(String(Math.max(1, Math.min(365, num))));
  };

  const handleSave = () => {
    const trimmed = title.trim();
    if (!trimmed) return;
    const parsedSteps = stepsRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const derivedType: HabitType = parsedSteps.length > 0 ? 'routine' : 'habit';
    const steps = parsedSteps.length > 0 ? parsedSteps : undefined;

    if (editingHabit && onUpdate) {
      onUpdate({
        id: editingHabit.id,
        title: trimmed,
        type: derivedType,
        frequency,
        intervalDays: frequency === 'daily' ? parsedInterval : undefined,
        steps,
      });
      clearOverrides();
      onClose();
      return;
    }

    // 0ms instant UI response: haptic + clear input + confirmation pill (keep modal & keyboard open for multi-add)
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
    setTitleOverride('');
    setStepsOverride('');
    setAddedToast(trimmed);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setAddedToast(null);
    }, 1250);

    const payload = {
      title: trimmed,
      type: derivedType,
      frequency,
      intervalDays: frequency === 'daily' ? parsedInterval : undefined,
      backfillPast,
      steps,
    };

    // Defer global state + background SVG/storage write so button tap stays 0ms lag
    requestAnimationFrame(() => {
      startTransition(() => {
        onSubmit(payload);
      });
    });
  };

  const handleDelete = () => {
    if (!editingHabit || !onDelete) return;
    onDelete(editingHabit.id);
    clearOverrides();
    onClose();
  };

  return (
    <SoftSheetModal visible={visible} onClose={handleClose}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: palette.ink }]}>
          {editingHabit ? 'Alışkanlık / Rutini Düzenle' : 'Yeni Alışkanlık / Rutin'}
        </Text>
        <Pressable
          onPress={handleClose}
          style={[styles.closeBtn, { backgroundColor: palette.surfaceSoft }]}
        >
          <Ionicons name="close" size={18} color={palette.muted} />
        </Pressable>
      </View>

      {/* Frequency: Günlük | Haftalık | Aylık (sliding pill + smooth hint reveal) */}
      <Text style={[styles.label, { color: palette.inkSecondary }]}>Tekrar Sıklığı</Text>
      <SoftSegmentedControl
        options={FREQ_OPTIONS}
        value={frequency}
        onChange={setFreqOverride}
        fontSize={12.5}
        verticalPadding={8.5}
        style={styles.segmentWrap}
      />

      {frequency === 'daily' ? (
        <View
          style={[
            styles.intervalCard,
            {
              backgroundColor: palette.surfaceTint,
              borderColor: palette.border,
            },
          ]}
        >
          <View style={styles.intervalTextCol}>
            <Text style={[styles.intervalTitle, { color: palette.ink }]}>
              Kaç günde bir tekrarlansın?
            </Text>
            <Text style={[styles.intervalSub, { color: palette.muted }]}>
              {parsedInterval === 1
                ? 'Her gün tekrarlanır (maks. 365 gün)'
                : `Her ${parsedInterval} günde bir takvime ve listeye eklenir`}
            </Text>
          </View>
          <View style={styles.stepperWrap}>
            <Pressable
              accessibilityLabel="Gün sayısını azalt"
              disabled={parsedInterval <= 1}
              onPress={() => stepInterval(-1)}
              style={({ pressed }) => [
                styles.stepBtn,
                {
                  backgroundColor: palette.surfaceSoft,
                  borderColor: palette.borderSoft,
                  opacity: parsedInterval <= 1 ? 0.4 : 1,
                },
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="remove" size={16} color={palette.ink} />
            </Pressable>
            <TextInput
              value={intervalRaw}
              onChangeText={handleIntervalChange}
              onBlur={() => setIntervalOverride(String(parsedInterval))}
              keyboardType="number-pad"
              maxLength={3}
              selectTextOnFocus
              style={[
                styles.intervalInput,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                  color: palette.blue,
                },
              ]}
            />
            <Pressable
              accessibilityLabel="Gün sayısını artır"
              disabled={parsedInterval >= 365}
              onPress={() => stepInterval(1)}
              style={({ pressed }) => [
                styles.stepBtn,
                {
                  backgroundColor: palette.surfaceSoft,
                  borderColor: palette.borderSoft,
                  opacity: parsedInterval >= 365 ? 0.4 : 1,
                },
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="add" size={16} color={palette.ink} />
            </Pressable>
          </View>
        </View>
      ) : (
        <Text style={[styles.helperHint, { color: palette.muted }]}>
          {frequency === 'weekly'
            ? 'Bu hafta tamamlanana kadar listede kalır; tamamladığın günün zincirine ve takvimine eklenir.'
            : 'Bu ay tamamlanana kadar listede kalır; tamamladığın günün zincirine ve takvimine eklenir.'}
        </Text>
      )}

      <Text style={[styles.label, { color: palette.inkSecondary }]}>Adı</Text>
      <TextInput
        value={title}
        onChangeText={setTitleOverride}
        returnKeyType="done"
        submitBehavior="submit"
        onSubmitEditing={handleSave}
        placeholder={
          frequency === 'weekly'
            ? 'Örn: Haftalık Oda & Masa Düzeni'
            : frequency === 'monthly'
            ? 'Örn: Aylık Bütçe Gözden Geçirme'
            : 'Örn: 15 dk Meditasyon veya Sabah Rutini'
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

      {showStepsField ? (
        <View style={styles.stepsBlock}>
          <View style={styles.stepsHeaderRow}>
            <Text style={[styles.label, { color: palette.inkSecondary, marginBottom: 0 }]}>
              Alt Adımlar (isteğe bağlı, virgülle ayır)
            </Text>
            <Pressable
              onPress={() => {
                setStepsOverride('');
                setStepsExpandedOverride(false);
              }}
              hitSlop={8}
            >
              <Text style={[styles.stepsHideText, { color: palette.muted }]}>Kaldır</Text>
            </Pressable>
          </View>
          <TextInput
            value={stepsRaw}
            onChangeText={setStepsOverride}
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
        </View>
      ) : (
        <Pressable
          onPress={() => setStepsExpandedOverride(true)}
          style={({ pressed }) => [
            styles.addStepsChip,
            {
              backgroundColor: palette.surfaceTint,
              borderColor: palette.borderSoft,
            },
            pressed && styles.pressed,
          ]}
        >
          <Ionicons name="list-outline" size={15} color={palette.blue} />
          <Text style={[styles.addStepsChipText, { color: palette.blue }]}>
            + Alt adım ekle (rutin zinciri için isteğe bağlı)
          </Text>
        </Pressable>
      )}

      {!editingHabit && (
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: backfillPast }}
          onPress={() => setBackfillPast((v) => !v)}
          style={[
            styles.backfillRow,
            {
              backgroundColor: backfillPast ? palette.emeraldBg : palette.surfaceTint,
              borderColor: backfillPast ? palette.emeraldBorder : palette.border,
            },
          ]}
        >
          <View
            style={[
              styles.backfillCheck,
              {
                backgroundColor: backfillPast ? palette.emerald : 'transparent',
                borderColor: backfillPast ? palette.emerald : palette.mutedLight,
              },
            ]}
          >
            {backfillPast && <Ionicons name="checkmark" size={13} color="#FFFFFF" />}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.backfillTitle, { color: palette.ink }]}>
              Geçmiş günlere de eklensin ve onaylansın mı?
            </Text>
            <Text style={[styles.backfillSub, { color: palette.muted }]}>
              {backfillPast
                ? 'Başlangıç tarihinden bugüne kadar tamamlandı işaretlenir.'
                : 'Kapalıysa bugünden başlar; geçmiş günler eksik gözükmez.'}
            </Text>
          </View>
        </Pressable>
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

      {editingHabit ? (
        <View style={styles.editActionRow}>
          <Pressable
            onPress={handleDelete}
            style={({ pressed }) => [
              styles.deleteHabitBtn,
              {
                backgroundColor: palette.roseSoft,
                borderColor: palette.rose,
              },
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="trash-outline" size={16} color={palette.rose} />
            <Text style={[styles.deleteHabitText, { color: palette.rose }]}>Sil</Text>
          </Pressable>
          <Pressable
            onPress={handleSave}
            style={({ pressed }) => [
              styles.submitBtn,
              { flex: 1, marginTop: 0, backgroundColor: palette.blue },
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
          <Text style={styles.submitText}>Zincire Ekle</Text>
        </Pressable>
      )}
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
  intervalCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  intervalTextCol: {
    flex: 1,
  },
  intervalTitle: {
    fontSize: 12.5,
    fontFamily: FONTS.bodySemiBold,
  },
  intervalSub: {
    fontSize: 11,
    fontFamily: FONTS.bodyRegular,
    marginTop: 2,
    lineHeight: 14.5,
  },
  stepperWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  stepBtn: {
    width: 32,
    height: 32,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  intervalInput: {
    width: 48,
    height: 32,
    borderRadius: 11,
    borderWidth: 1,
    textAlign: 'center',
    fontSize: 14,
    fontFamily: FONTS.displayBold,
    fontVariant: ['tabular-nums'],
    paddingVertical: 0,
    paddingHorizontal: 4,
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
  stepsBlock: {
    gap: 6,
  },
  stepsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepsHideText: {
    fontSize: 11.5,
    fontFamily: FONTS.bodySemiBold,
  },
  addStepsChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  addStepsChipText: {
    fontSize: 12.5,
    fontFamily: FONTS.bodySemiBold,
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
  backfillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  backfillCheck: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.6,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  backfillTitle: {
    fontSize: 12.5,
    fontFamily: FONTS.bodySemiBold,
    lineHeight: 16.5,
  },
  backfillSub: {
    fontSize: 11,
    fontFamily: FONTS.bodyRegular,
    marginTop: 1.5,
    lineHeight: 14.5,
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
    marginTop: 4,
  },
  deleteHabitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  deleteHabitText: {
    fontSize: 14,
    fontFamily: FONTS.bodyBold,
    includeFontPadding: false,
  },
});
