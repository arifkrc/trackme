import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SoftSheetModal } from '@/components/SoftSheetModal';
import { WrappedReportModal } from '@/components/WrappedReportModal';
import { useAppStore } from '@/store/AppContext';
import { getCardShadow } from '@/theme/colors';
import { computeChainStats } from '@/utils/chainStats';
import { formatCurrencyTRY, getTodayDate } from '@/utils/dates';

const REMINDER_PRESETS = [
  { label: 'Sabah', time: '08:30' },
  { label: 'Öğle', time: '13:00' },
  { label: 'Akşam', time: '20:30' },
  { label: 'Gece', time: '22:30' },
];

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const {
    state,
    palette,
    toggleThemeMode,
    addPaymentGroup,
    deletePaymentGroup,
    addReminder,
    toggleReminder,
    deleteReminder,
    resetWithFreshUser,
  } = useAppStore();

  const [reminderModalOpen, setReminderModalOpen] = useState(false);
  const [remLabel, setRemLabel] = useState('Öğle');
  const [remTime, setRemTime] = useState('13:00');
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [freshName, setFreshName] = useState('');
  const [wrappedOpen, setWrappedOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');

  const cardShadow = useMemo(() => getCardShadow(palette.mode), [palette.mode]);
  const today = useMemo(() => getTodayDate(), []);
  const stats = useMemo(
    () => computeChainStats(state.completions, state.habits, 'all'),
    [state.completions, state.habits]
  );

  const totalIncome = useMemo(
    () => state.incomes.reduce((s, i) => s + i.amount, 0),
    [state.incomes]
  );
  const totalExpense = useMemo(
    () => state.expenses.reduce((s, e) => s + e.amount, 0),
    [state.expenses]
  );
  const recurringTotal = useMemo(
    () => state.recurringPayments.reduce((s, r) => s + r.amount, 0),
    [state.recurringPayments]
  );

  const initials = state.userName
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const activeRemindersCount = state.reminders.filter((r) => r.enabled).length;

  const handleSaveReminder = () => {
    const cleanTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(remTime.trim())
      ? remTime.trim()
      : '13:00';
    addReminder({ label: remLabel.trim() || 'Hatırlatıcı', time: cleanTime });
    setReminderModalOpen(false);
  };

  const handleConfirmFreshStart = () => {
    const trimmed = freshName.trim();
    if (!trimmed) return;
    resetWithFreshUser(trimmed);
    setFreshName('');
    setResetModalOpen(false);
  };

  const handleAddGroup = () => {
    const trimmed = newGroupName.trim();
    if (!trimmed) return;
    addPaymentGroup(trimmed);
    setNewGroupName('');
  };

  return (
    <LinearGradient
      colors={[palette.bgGradientTop, palette.bg, palette.bgGradientBottom]}
      style={styles.screen}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom, 12) + 128 },
        ]}
      >
        <View>
          <Text style={[styles.screenTitle, { color: palette.ink }]}>Profil</Text>
          <Text style={[styles.screenSubtitle, { color: palette.muted }]}>
            Kişisel özet & tercihler
          </Text>
        </View>

        {/* Hero Card */}
        <View
          style={[
            styles.heroCard,
            cardShadow,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <LinearGradient
            colors={[palette.blueSky, palette.blue]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.avatar}
          >
            <Text style={styles.avatarText}>{initials || 'MT'}</Text>
          </LinearGradient>

          <View style={{ flex: 1 }}>
            <Text style={[styles.userName, { color: palette.ink }]}>{state.userName}</Text>
            <Text style={[styles.userSub, { color: palette.muted }]}>
              MeTracker · {today.getFullYear()} Hedef Yılı
            </Text>
          </View>

          <View style={styles.scoreCol}>
            <Text style={[styles.scoreVal, { color: palette.blue }]}>{stats.score}</Text>
            <Text style={[styles.scoreSub, { color: palette.mutedLight }]}>Skor</Text>
          </View>
        </View>

        {/* 3 Compact Stat Cards */}
        <View style={styles.statsRow}>
          <View
            style={[
              styles.statBox,
              cardShadow,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Text style={[styles.statNum, { color: palette.emerald }]}>{stats.streak}g</Text>
            <Text style={[styles.statLabel, { color: palette.muted }]}>Aktif Seri</Text>
          </View>
          <View
            style={[
              styles.statBox,
              cardShadow,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Text style={[styles.statNum, { color: palette.blue }]}>{stats.bestStreak}g</Text>
            <Text style={[styles.statLabel, { color: palette.muted }]}>En Uzun</Text>
          </View>
          <View
            style={[
              styles.statBox,
              cardShadow,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Text style={[styles.statNum, { color: palette.ink }]}>{state.habits.length}</Text>
            <Text style={[styles.statLabel, { color: palette.muted }]}>Aktif Zincir</Text>
          </View>
        </View>

        {/* MeTracker Wrapped / Period Report Card */}
        <Pressable
          onPress={() => setWrappedOpen(true)}
          style={({ pressed }) => [pressed && styles.pressed]}
        >
          <LinearGradient
            colors={['#1E40AF', '#007AFF', '#38BDF8']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.wrappedCard, cardShadow]}
          >
            <View style={styles.wrappedIconBox}>
              <Ionicons name="sparkles-outline" size={20} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.wrappedTitle}>MeTracker Wrapped</Text>
              <Text style={styles.wrappedSub}>
                Haftalık, aylık & yıllık zincir, hedef arşivi ve finans raporu
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#E0F2FE" />
          </LinearGradient>
        </Pressable>

        {/* Multiple Daily Reminders Card (Sabah, Akşam, + Ekle) */}
        <View
          style={[
            styles.card,
            cardShadow,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={styles.cardHeaderRow}>
            <View style={styles.settingLeft}>
              <Ionicons name="notifications-outline" size={16} color={palette.blue} />
              <Text style={[styles.cardTitle, { color: palette.ink, marginBottom: 0 }]}>
                Günlük Hatırlatıcılar ({activeRemindersCount})
              </Text>
            </View>
            <Pressable onPress={() => setReminderModalOpen(true)}>
              <Text style={[styles.linkAction, { color: palette.blue }]}>+ Ekle</Text>
            </Pressable>
          </View>

          <View style={{ gap: 8, marginTop: 12 }}>
            {state.reminders.length === 0 ? (
              <Text style={[styles.emptyRemText, { color: palette.mutedLight }]}>
                Henüz hatırlatıcı yok. Sabah veya akşam için ekleyebilirsin.
              </Text>
            ) : (
              state.reminders.map((rem) => (
                <View
                  key={rem.id}
                  style={[
                    styles.reminderRow,
                    {
                      backgroundColor: palette.surfaceTint,
                      borderColor: rem.enabled ? palette.border : palette.borderSoft,
                    },
                  ]}
                >
                  <View style={[styles.remTimeBadge, { backgroundColor: palette.blueSoft }]}>
                    <Text
                      style={[
                        styles.remTimeText,
                        { color: rem.enabled ? palette.blue : palette.mutedLight },
                      ]}
                    >
                      {rem.time}
                    </Text>
                  </View>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.remLabel,
                      { color: rem.enabled ? palette.ink : palette.mutedLight },
                    ]}
                  >
                    {rem.label}
                  </Text>
                  <Switch
                    value={rem.enabled}
                    onValueChange={() => toggleReminder(rem.id)}
                    trackColor={{ false: palette.border, true: palette.emerald }}
                    thumbColor="#FFFFFF"
                  />
                  <Pressable
                    accessibilityLabel="Hatırlatıcıyı sil"
                    onPress={() => deleteReminder(rem.id)}
                    hitSlop={8}
                    style={styles.remDelBtn}
                  >
                    <Ionicons name="close" size={15} color={palette.mutedLight} />
                  </Pressable>
                </View>
              ))
            )}
          </View>
        </View>

        {/* Financial Summary */}
        <View
          style={[
            styles.card,
            cardShadow,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Text style={[styles.cardTitle, { color: palette.ink }]}>Finansal Özet</Text>
          <View style={styles.infoRow}>
            <Text style={[styles.infoLabel, { color: palette.muted }]}>Bu Ay Net Kalan</Text>
            <Text style={[styles.infoValue, { color: palette.blue }]}>
              {formatCurrencyTRY(totalIncome - totalExpense)}
            </Text>
          </View>
          <View style={[styles.infoRow, { borderTopWidth: 1, borderTopColor: palette.borderSoft }]}>
            <Text style={[styles.infoLabel, { color: palette.muted }]}>
              Sabit Aylık Ödemeler ({state.recurringPayments.length})
            </Text>
            <Text style={[styles.infoValue, { color: palette.ink }]}>
              {formatCurrencyTRY(recurringTotal)}
            </Text>
          </View>
          <View style={[styles.infoRow, { borderTopWidth: 1, borderTopColor: palette.borderSoft }]}>
            <Text style={[styles.infoLabel, { color: palette.muted }]}>Aktif Hedef Sayısı</Text>
            <Text style={[styles.infoValue, { color: palette.ink }]}>
              {state.goals.length} hedef
            </Text>
          </View>
        </View>

        {/* Appearance & App Settings */}
        <View
          style={[
            styles.card,
            cardShadow,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Text style={[styles.cardTitle, { color: palette.ink }]}>Görünüm & Ayarlar</Text>

          <View style={styles.infoRow}>
            <View style={styles.settingLeft}>
              <Ionicons
                name={palette.mode === 'dark' ? 'moon' : 'sunny'}
                size={16}
                color={palette.blue}
              />
              <Text style={[styles.infoLabel, { color: palette.ink }]}>Koyu Tema</Text>
            </View>
            <Switch
              value={palette.mode === 'dark'}
              onValueChange={toggleThemeMode}
              trackColor={{ false: palette.border, true: palette.blue }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={[styles.infoRow, { borderTopWidth: 1, borderTopColor: palette.borderSoft }]}>
            <Text style={[styles.infoLabel, { color: palette.muted }]}>Para Birimi</Text>
            <Text style={[styles.infoValue, { color: palette.ink }]}>TRY (₺)</Text>
          </View>

          {/* Manageable Parent Payment Groups (used inside Recurring Payment modal) */}
          <View
            style={[
              styles.groupsSection,
              { borderTopWidth: 1, borderTopColor: palette.borderSoft },
            ]}
          >
            <View style={styles.groupsHeader}>
              <View style={styles.settingLeft}>
                <Ionicons name="layers-outline" size={16} color={palette.blue} />
                <Text style={[styles.infoLabel, { color: palette.ink }]}>
                  Üst Ödeme Grupları
                </Text>
              </View>
              <Text style={[styles.groupsCount, { color: palette.mutedLight }]}>
                {state.paymentGroups.length} grup
              </Text>
            </View>
            <Text style={[styles.groupsHint, { color: palette.muted }]}>
              Düzenli ödeme eklerken seçebileceğin platform grupları (YouTube, Apple vb.)
            </Text>

            {state.paymentGroups.length > 0 && (
              <View style={styles.groupsWrap}>
                {state.paymentGroups.map((group) => (
                  <View
                    key={group}
                    style={[
                      styles.groupChip,
                      {
                        backgroundColor: palette.blueSoft,
                        borderColor: palette.border,
                      },
                    ]}
                  >
                    <Text style={[styles.groupChipText, { color: palette.blue }]}>
                      {group}
                    </Text>
                    <Pressable
                      onPress={() => deletePaymentGroup(group)}
                      hitSlop={6}
                      accessibilityLabel={`${group} grubunu sil`}
                    >
                      <Ionicons name="close" size={13} color={palette.blue} />
                    </Pressable>
                  </View>
                ))}
              </View>
            )}

            <View style={styles.addGroupRow}>
              <TextInput
                value={newGroupName}
                onChangeText={setNewGroupName}
                placeholder="Örn: YouTube, Netflix, Apple..."
                placeholderTextColor={palette.mutedLight}
                returnKeyType="done"
                onSubmitEditing={handleAddGroup}
                style={[
                  styles.addGroupInput,
                  {
                    backgroundColor: palette.surfaceTint,
                    borderColor: palette.border,
                    color: palette.ink,
                  },
                ]}
              />
              <Pressable
                onPress={handleAddGroup}
                style={({ pressed }) => [
                  styles.addGroupBtn,
                  {
                    backgroundColor: palette.blue,
                    opacity: newGroupName.trim() ? 1 : 0.45,
                  },
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons name="add" size={16} color="#FFFFFF" />
                <Text style={styles.addGroupBtnText}>Ekle</Text>
              </Pressable>
            </View>
          </View>
        </View>

        {/* Reset Demo Data Button -> Opens Name Prompt for Fresh 0-Data Start */}
        <Pressable
          onPress={() => {
            setFreshName('');
            setResetModalOpen(true);
          }}
          style={({ pressed }) => [
            styles.resetBtn,
            { backgroundColor: palette.surface, borderColor: palette.border },
            pressed && styles.pressed,
          ]}
        >
          <Text style={[styles.resetBtnText, { color: palette.muted }]}>
            Demo Verilerini Sıfırla
          </Text>
        </Pressable>
      </ScrollView>

      {/* Add Reminder Soft Modal */}
      <SoftSheetModal
        visible={reminderModalOpen}
        onClose={() => setReminderModalOpen(false)}
      >
        <View style={styles.modalHeader}>
          <Text style={[styles.modalTitle, { color: palette.ink }]}>Yeni Hatırlatıcı</Text>
          <Pressable
            onPress={() => setReminderModalOpen(false)}
            style={[styles.closeBtn, { backgroundColor: palette.surfaceSoft }]}
          >
            <Ionicons name="close" size={18} color={palette.muted} />
          </Pressable>
        </View>

        <View style={styles.presetRow}>
          {REMINDER_PRESETS.map((p) => {
            const active = remLabel === p.label && remTime === p.time;
            return (
              <Pressable
                key={p.label}
                onPress={() => {
                  setRemLabel(p.label);
                  setRemTime(p.time);
                }}
                style={[
                  styles.presetChip,
                  {
                    backgroundColor: active ? palette.blue : palette.surfaceSoft,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.presetChipText,
                    { color: active ? '#FFFFFF' : palette.inkSecondary },
                  ]}
                >
                  {p.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.inputRow}>
          <View style={{ flex: 1.4 }}>
            <Text style={[styles.inputLabel, { color: palette.inkSecondary }]}>Başlık</Text>
            <TextInput
              value={remLabel}
              onChangeText={setRemLabel}
              placeholder="Sabah / Akşam..."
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
            <Text style={[styles.inputLabel, { color: palette.inkSecondary }]}>Saat (SS:DD)</Text>
            <TextInput
              value={remTime}
              onChangeText={setRemTime}
              placeholder="09:00"
              placeholderTextColor={palette.mutedLight}
              style={[
                styles.input,
                {
                  backgroundColor: palette.surfaceTint,
                  borderColor: palette.border,
                  color: palette.blue,
                  fontWeight: '700',
                },
              ]}
            />
          </View>
        </View>

        <Pressable
          onPress={handleSaveReminder}
          style={({ pressed }) => [
            styles.submitBtn,
            { backgroundColor: palette.blue },
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.submitText}>Hatırlatıcı Ekle</Text>
        </Pressable>
      </SoftSheetModal>
      {/* Fresh 0-Data User Name Modal */}
      <SoftSheetModal
        visible={resetModalOpen}
        onClose={() => setResetModalOpen(false)}
      >
        <View style={styles.modalHeader}>
          <Text style={[styles.modalTitle, { color: palette.ink }]}>Temiz Başlangıç</Text>
          <Pressable
            onPress={() => setResetModalOpen(false)}
            style={[styles.closeBtn, { backgroundColor: palette.surfaceSoft }]}
          >
            <Ionicons name="close" size={18} color={palette.muted} />
          </Pressable>
        </View>

        <Text style={[styles.modalDesc, { color: palette.muted }]}>
          Tüm demo verileri silinecek ve girdiğin isimle uygulama 0 veriyle açılacak.
        </Text>

        <Text style={[styles.inputLabel, { color: palette.inkSecondary }]}>Adın</Text>
        <TextInput
          value={freshName}
          onChangeText={setFreshName}
          placeholder="Örn: Arif"
          placeholderTextColor={palette.mutedLight}
          autoFocus
          returnKeyType="done"
          onSubmitEditing={handleConfirmFreshStart}
          style={[
            styles.input,
            {
              backgroundColor: palette.surfaceTint,
              borderColor: palette.border,
              color: palette.ink,
            },
          ]}
        />

        <Pressable
          onPress={handleConfirmFreshStart}
          style={({ pressed }) => [
            styles.submitBtn,
            { backgroundColor: palette.blue, opacity: freshName.trim() ? 1 : 0.45 },
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.submitText}>Sıfırdan Başla</Text>
        </Pressable>
      </SoftSheetModal>
      <WrappedReportModal
        visible={wrappedOpen}
        onClose={() => setWrappedOpen(false)}
      />
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 16,
    gap: 14,
  },
  screenTitle: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  screenSubtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  heroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderRadius: 28,
    padding: 16,
    borderWidth: 1,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '800',
  },
  userName: {
    fontSize: 17,
    fontWeight: '800',
  },
  userSub: {
    fontSize: 12,
    marginTop: 2,
  },
  scoreCol: {
    alignItems: 'flex-end',
  },
  scoreVal: {
    fontSize: 24,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  scoreSub: {
    fontSize: 11,
    fontWeight: '600',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  statBox: {
    flex: 1,
    borderRadius: 20,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
  },
  statNum: {
    fontSize: 18,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    fontSize: 11,
    marginTop: 2,
    fontWeight: '500',
  },
  wrappedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 24,
    padding: 15,
  },
  wrappedIconBox: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.20)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  wrappedTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  wrappedSub: {
    color: '#E0F2FE',
    fontSize: 11.5,
    marginTop: 2,
  },
  card: {
    borderRadius: 26,
    padding: 16,
    borderWidth: 1,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 8,
  },
  linkAction: {
    fontSize: 13,
    fontWeight: '700',
  },
  emptyRemText: {
    fontSize: 12,
    textAlign: 'center',
    paddingVertical: 8,
  },
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
  },
  remTimeBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  remTimeText: {
    fontSize: 13,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  remLabel: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '600',
  },
  remDelBtn: {
    padding: 4,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  settingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  infoLabel: {
    fontSize: 13,
    fontWeight: '500',
  },
  infoValue: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  resetBtn: {
    borderRadius: 18,
    paddingVertical: 13,
    alignItems: 'center',
    borderWidth: 1,
  },
  resetBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.78,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  modalDesc: {
    fontSize: 12.5,
    lineHeight: 18,
    marginBottom: 14,
    marginTop: -4,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  presetChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 12,
    alignItems: 'center',
  },
  presetChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  inputRow: {
    flexDirection: 'row',
    gap: 10,
  },
  inputLabel: {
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
    marginBottom: 14,
  },
  submitBtn: {
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
  },
  submitText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  groupsSection: {
    paddingTop: 12,
    marginTop: 2,
    gap: 10,
  },
  groupsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  groupsCount: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  groupsHint: {
    fontSize: 11.5,
    lineHeight: 16,
    marginTop: -4,
  },
  groupsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  groupChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 99,
    borderWidth: 1,
  },
  groupChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  addGroupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  addGroupInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 13,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
  },
  addGroupBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 13,
  },
  addGroupBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
});
