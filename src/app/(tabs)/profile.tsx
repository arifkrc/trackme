import React, { useCallback, useDeferredValue, useMemo, useRef, useState } from 'react';
import {
  Keyboard,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';
import { AppText as Text } from '@/components/AppText';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  CalendarVisibilityModal,
  countHiddenInCalendarMode,
} from '@/components/CalendarVisibilityModal';
import { ChainReportModal } from '@/components/ChainReportModal';
import { FaqModal } from '@/components/FaqModal';
import { GentleFlowerSnow } from '@/components/GentleFlowerSnow';
import { OnboardingGuide } from '@/components/OnboardingGuide';
import { SoftEnterView } from '@/components/SoftEnterView';
import { SoftSegmentedControl } from '@/components/SoftSegmentedControl';
import { SavingsGoalsCard } from '@/components/SavingsGoalsCard';
import { SoftSheetModal } from '@/components/SoftSheetModal';
import { SoftToggle } from '@/components/SoftToggle';
import { WalletSummaryModal } from '@/components/WalletSummaryModal';
import { useActiveTabIndex, useFocusedStore } from '@/hooks/useFocusedStore';
import { useKeyboardScroll } from '@/hooks/useKeyboardScroll';
import type { AppContextValue } from '@/store/AppContext';
import { getCardShadow } from '@/theme/colors';
import { FONTS } from '@/theme/typography';
import {
  CATEGORY_ICON_CHOICES,
  CURRENCY_OPTIONS,
  EXPENSE_CATEGORIES,
  getCurrencyOption,
  getNotificationSoundOption,
  NOTIFICATION_SOUND_OPTIONS,
  type ExpenseCategory,
  type IoniconsName,
  type ReminderTarget,
} from '@/types/app';
import {
  lockTabPagerDuringVerticalScroll,
  unlockTabPagerAfterVerticalScroll,
} from '@/utils/pagerLock';
import { exportBackupJson, pickAndParseBackupJson } from '@/utils/backup';
import { showAlert, showConfirm } from '@/utils/platformAlert';
import { isSpecialUserName, SPECIAL_PROFILE_TITLE } from '@/utils/specialUser';
import { triggerSmoothThemeTransition } from '@/utils/themeTransition';
import { computeChainStats } from '@/utils/chainStats';
import { diffDays, formatCurrency, parseDateKey, toMonthKey } from '@/utils/dates';
import { getRecurringMonthlyEstimate, isRecurringIncome } from '@/utils/recurring';
import {
  playNotificationSoundPreview,
  sendTestReminderNotification,
} from '@/utils/notifications';
import {
  searchProfileEverything,
  type ProfileSearchResult,
} from '@/utils/profileSearch';

const REMINDER_TARGET_OPTIONS: { id: ReminderTarget; label: string }[] = [
  { id: 'habits', label: 'Rutinler' },
  { id: 'payments', label: 'Ödemeler' },
];

const REMINDER_PRESETS = [
  { label: 'Sabah', digits: '0830' },
  { label: 'Öğle', digits: '1300' },
  { label: 'Akşam', digits: '2030' },
  { label: 'Gece', digits: '2230' },
];

/**
 * Keeps only numeric digits (max 4 -> HHMM) and enforces valid 24-hour clock bounds (00:00-23:59).
 * Deleting works smoothly without getting trapped on ':'.
 */
function sanitizeTimeDigits(raw: string, prev: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length < prev.length) {
    return digits.slice(0, 4);
  }
  let out = '';
  for (let i = 0; i < digits.length && out.length < 4; i += 1) {
    const ch = digits[i];
    if (out.length === 0) {
      out += ch <= '2' ? ch : `0${ch}`;
    } else if (out.length === 1) {
      if (out[0] === '2' && ch > '3') continue;
      out += ch;
    } else if (out.length === 2) {
      if (ch > '5') continue;
      out += ch;
    } else {
      out += ch;
    }
  }
  return out.slice(0, 4);
}

const ProfileScreenContent = React.memo(function ProfileScreenContent({
  store,
}: {
  store: AppContextValue;
}) {
  const insets = useSafeAreaInsets();
  const { scrollViewRef, keyboardHeight, handleScroll, scheduleFocusScroll } =
    useKeyboardScroll(28);
  const {
    state,
    palette,
    todayKey: storeTodayKey,
    lastAddedId,
    toggleThemeMode,
    setCurrency,
    addPaymentGroup,
    deletePaymentGroup,
    addExpenseCategory,
    updateExpenseCategory,
    deleteExpenseCategory,
    addSavingsGoal,
    depositSavingsGoal,
    updateSavingsGoal,
    deleteSavingsGoal,
    addReminder,
    toggleReminder,
    deleteReminder,
    setNotificationSound,
    setUserName,
    markBackupExported,
    importBackupState,
    resetWithFreshUser,
  } = store;

  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');

  const [reminderModalOpen, setReminderModalOpen] = useState(false);
  const [remTarget, setRemTarget] = useState<ReminderTarget>('habits');
  const [remLabel, setRemLabel] = useState('');
  const [remTimeDigits, setRemTimeDigits] = useState('');
  const [timeFocused, setTimeFocused] = useState(false);
  const timeInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [freshName, setFreshName] = useState('');
  const [wipeModalOpen, setWipeModalOpen] = useState(false);
  const [wipeConfirmText, setWipeConfirmText] = useState('');
  const [chainReportOpen, setChainReportOpen] = useState(false);
  const [walletSummaryOpen, setWalletSummaryOpen] = useState(false);
  const [zincirHubOpen, setZincirHubOpen] = useState(false);
  const [cuzdanHubOpen, setCuzdanHubOpen] = useState(false);
  const [faqModalOpen, setFaqModalOpen] = useState(false);
  const [faqFocusId, setFaqFocusId] = useState<string | null>(null);
  const [calFilterMode, setCalFilterMode] = useState<'habits' | 'finance' | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [pendingThemeFlip, setPendingThemeFlip] = useState<{
    fromMode: 'light' | 'dark';
    toDark: boolean;
  } | null>(null);
  const [scoreGuideOpen, setScoreGuideOpen] = useState(false);

  const isDarkNow = palette.mode === 'dark';
  const darkSwitchVisual =
    pendingThemeFlip && pendingThemeFlip.fromMode === palette.mode
      ? pendingThemeFlip.toDark
      : isDarkNow;

  const handleSmoothThemeToggle = useCallback(() => {
    // Flip compact pill immediately at 120fps and run silky UI-thread crossfade veil
    const nextDark = !darkSwitchVisual;
    setPendingThemeFlip({ fromMode: palette.mode, toDark: nextDark });
    triggerSmoothThemeTransition(palette.bg, toggleThemeMode);
  }, [darkSwitchVisual, palette.bg, palette.mode, toggleThemeMode]);
  const [usageGuideOpen, setUsageGuideOpen] = useState(false);
  const [currencyModalOpen, setCurrencyModalOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [paymentGroupsExpanded, setPaymentGroupsExpanded] = useState(false);
  const [categoriesExpanded, setCategoriesExpanded] = useState(false);
  const [catLabelInput, setCatLabelInput] = useState('');
  const [catIconInput, setCatIconInput] = useState<IoniconsName>('cart-outline');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);

  const catFadeColors = useMemo<readonly [string, string, string]>(
    () =>
      palette.mode === 'dark'
        ? ['rgba(24, 28, 36, 0)', 'rgba(24, 28, 36, 0.78)', '#181C24']
        : ['rgba(255, 255, 255, 0)', 'rgba(255, 255, 255, 0.82)', '#FFFFFF'],
    [palette.mode]
  );

  // Crisp, clearly readable separators inside Profile cards (light: cool slate, dark: soft steel)
  const separatorColor =
    palette.mode === 'dark' ? 'rgba(148, 163, 184, 0.26)' : '#D5DCE6';
  const sectionSeparatorColor =
    palette.mode === 'dark' ? 'rgba(148, 163, 184, 0.34)' : '#C4CEDB';

  const expenseCategories = useMemo(
    () =>
      state.expenseCategories && state.expenseCategories.length > 0
        ? state.expenseCategories
        : EXPENSE_CATEGORIES,
    [state.expenseCategories]
  );

  const activeCurrency = getCurrencyOption(state.currency);
  const [soundTarget, setSoundTarget] = useState<ReminderTarget>('habits');
  const activeHabitSound = getNotificationSoundOption(state.notificationSound);
  const activePaymentSound = getNotificationSoundOption(
    state.paymentNotificationSound ?? state.notificationSound
  );
  const activeSound =
    soundTarget === 'payments' ? activePaymentSound : activeHabitSound;
  const [testNotifFeedback, setTestNotifFeedback] = useState<string | null>(null);
  const [backupFeedback, setBackupFeedback] = useState<string | null>(null);

  const fmtMoney = useCallback(
    (val: number) => formatCurrency(val, state.currency),
    [state.currency]
  );

  const savingsSummary = useMemo(() => {
    const list = state.savingsGoals ?? [];
    let active = 0;
    let completed = 0;
    let totalSaved = 0;
    for (const g of list) {
      totalSaved += g.saved;
      if (g.target > 0 && g.saved >= g.target) completed += 1;
      else active += 1;
    }
    return { active, completed, totalSaved };
  }, [state.savingsGoals]);

  const recurringExpenseMonthly = useMemo(
    () =>
      state.recurringPayments
        .filter((r) => !isRecurringIncome(r))
        .reduce((s, r) => s + getRecurringMonthlyEstimate(r), 0),
    [state.recurringPayments]
  );

  const handleStartEditName = useCallback(() => {
    setNameDraft(state.userName);
    setEditingName(true);
  }, [state.userName]);

  const handleSaveUserName = useCallback(() => {
    const cleaned = nameDraft.trim().slice(0, 28);
    if (cleaned) {
      setUserName(cleaned);
    }
    setEditingName(false);
  }, [nameDraft, setUserName]);

  const handleExportBackup = useCallback(async () => {
    const res = await exportBackupJson(state);
    if (res.ok) {
      markBackupExported();
      setBackupFeedback('Yedek hazır');
      setTimeout(() => setBackupFeedback(null), 2200);
    } else if (res.error) {
      showAlert('Yedekleme Hatası', res.error);
    }
  }, [state, markBackupExported]);

  const handleImportBackup = useCallback(async () => {
    const res = await pickAndParseBackupJson();
    if (!res.ok) {
      if (!res.canceled && res.error) {
        showAlert('Geri Yükleme Hatası', res.error);
      }
      return;
    }

    showConfirm({
      title: 'Yedekten Geri Yükle',
      message: `${res.summary}\n\nMevcut yerel verilerinin üzerine bu yedek yüklensin mi?`,
      confirmLabel: 'Geri Yükle',
      onConfirm: () => {
        importBackupState(res.state).then(() => {
          setBackupFeedback('Geri yüklendi');
          setTimeout(() => setBackupFeedback(null), 2400);
        });
      },
    });
  }, [importBackupState]);

  const handleSendTestNotif = useCallback(
    async (target: ReminderTarget) => {
      const res = await sendTestReminderNotification(state, target);
      if (res.ok) {
        setTestNotifFeedback(target === 'payments' ? 'Ödeme gönderildi' : 'Rutin gönderildi');
      } else if (res.permission !== 'granted') {
        setTestNotifFeedback('İzin gerekli');
        showConfirm({
          title: 'Bildirim İzni Gerekli',
          message:
            'Hatırlatıcı bildirimlerini gösterebilmek için cihaz ayarlarından MeTracker bildirim iznini açman gerekiyor.',
          confirmLabel: 'Ayarları Aç',
          onConfirm: () => {
            Linking.openSettings().catch(() => {});
          },
        });
      } else {
        setTestNotifFeedback('Hata oluştu');
      }
      setTimeout(() => setTestNotifFeedback(null), 2000);
    },
    [state]
  );

  const cardShadow = useMemo(() => getCardShadow(palette.mode), [palette.mode]);
  const today = useMemo(() => parseDateKey(storeTodayKey), [storeTodayKey]);
  const backupAgeInfo = useMemo(() => {
    if (!state.lastBackupAt) {
      return { label: 'Henüz yedek alınmadı', stale: false };
    }
    const days = Math.max(0, diffDays(today, parseDateKey(state.lastBackupAt)));
    if (days === 0) return { label: 'Son yedek: Bugün', stale: false };
    if (days === 1) return { label: 'Son yedek: Dün', stale: false };
    return { label: `Son yedek: ${days} gün önce`, stale: days >= 30 };
  }, [state.lastBackupAt, today]);

  const stats = useMemo(
    () =>
      computeChainStats(
        state.completions,
        state.habits,
        'all',
        state.installedAt,
        state.freezeDates
      ),
    [state.completions, state.habits, state.installedAt, state.freezeDates]
  );

  const currentMonthKey = useMemo(
    () => toMonthKey(today.getFullYear(), today.getMonth()),
    [today]
  );

  const usedFreezesThisMonth = useMemo(
    () =>
      (state.freezeDates ?? []).filter((d) => d.startsWith(currentMonthKey)).length,
    [state.freezeDates, currentMonthKey]
  );
  const remainingFreezesThisMonth = Math.max(0, 2 - usedFreezesThisMonth);
  const hiddenCalHabitsCount = useMemo(
    () => countHiddenInCalendarMode(state.calendarVisibility, 'habits'),
    [state.calendarVisibility]
  );
  const hiddenCalFinanceCount = useMemo(
    () => countHiddenInCalendarMode(state.calendarVisibility, 'finance'),
    [state.calendarVisibility]
  );
  const totalHiddenCalCount = hiddenCalHabitsCount + hiddenCalFinanceCount;

  const searchResults = useMemo(
    () => searchProfileEverything(deferredSearchQuery, state),
    [deferredSearchQuery, state]
  );

  const handleRunSearchResult = useCallback(
    (res: ProfileSearchResult) => {
      Keyboard.dismiss();
      setSearchQuery('');
      const act = res.action;
      switch (act.type) {
        case 'toggleTheme':
          handleSmoothThemeToggle();
          break;
        case 'openCurrency':
          setCurrencyModalOpen(true);
          break;
        case 'openZincir':
          setZincirHubOpen(true);
          break;
        case 'openChainReport':
          setChainReportOpen(true);
          break;
        case 'openScoreGuide':
          setScoreGuideOpen(true);
          break;
        case 'openCuzdan':
          if (act.focus === 'groups') setPaymentGroupsExpanded(true);
          if (act.focus === 'categories') setCategoriesExpanded(true);
          setCuzdanHubOpen(true);
          break;
        case 'openWalletSummary':
          setWalletSummaryOpen(true);
          break;
        case 'openCalendar':
          setCalFilterMode(act.mode ?? 'habits');
          break;
        case 'openFaq':
          setFaqFocusId(act.faqId ?? null);
          setFaqModalOpen(true);
          break;
        case 'openUsageGuide':
          setUsageGuideOpen(true);
          break;
        case 'openReminderModal':
          setRemLabel('');
          setRemTimeDigits('');
          setReminderModalOpen(true);
          break;
        case 'testNotification':
          handleSendTestNotif(act.target);
          break;
        case 'exportBackup':
          handleExportBackup();
          break;
        case 'importBackup':
          handleImportBackup();
          break;
        case 'editName':
          handleStartEditName();
          break;
        case 'openDemoReset':
          setFreshName(state.userName);
          setResetModalOpen(true);
          break;
        case 'openWipeAll':
          setWipeConfirmText('');
          setWipeModalOpen(true);
          break;
      }
    },
    [
      handleSmoothThemeToggle,
      handleSendTestNotif,
      handleExportBackup,
      handleImportBackup,
      handleStartEditName,
      state.userName,
    ]
  );

  const thisMonthNetBalance = useMemo(() => {
    let inc = 0;
    for (const i of state.incomes) {
      if (i.date.startsWith(currentMonthKey)) inc += i.amount;
    }
    let exp = 0;
    for (const e of state.expenses) {
      if (e.date.startsWith(currentMonthKey)) exp += e.amount;
    }
    let savDeducted = 0;
    for (const tx of state.savingsTransactions ?? []) {
      if (tx.date.startsWith(currentMonthKey) && tx.deductFromBalance) {
        savDeducted += tx.amount;
      }
    }
    return inc - exp - savDeducted;
  }, [state.incomes, state.expenses, state.savingsTransactions, currentMonthKey]);

  const activeTabIndex = useActiveTabIndex();
  const isSpecialUser = isSpecialUserName(state.userName);

  const initials =
    state.userName
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((p) => Array.from(p)[0] ?? '')
      .slice(0, 2)
      .join('')
      .toLocaleUpperCase('tr-TR') || 'M';

  const activeRemindersCount = state.reminders.filter((r) => r.enabled).length;

  const isReminderTimeComplete = remTimeDigits.length === 4;

  const handleSaveReminder = () => {
    if (!isReminderTimeComplete) return;
    const cleanTime = `${remTimeDigits.slice(0, 2)}:${remTimeDigits.slice(2, 4)}`;
    addReminder({
      label:
        remLabel.trim() ||
        (remTarget === 'payments' ? 'Ödeme Takibi' : 'Rutin Hatırlatıcı'),
      time: cleanTime,
      target: remTarget,
    });
    setRemLabel('');
    setRemTimeDigits('');
    setRemTarget('habits');
    setReminderModalOpen(false);
  };

  const handleConfirmFreshStart = () => {
    const trimmed = freshName.trim();
    if (!trimmed) return;
    resetWithFreshUser(trimmed);
    setFreshName('');
    setResetModalOpen(false);
  };

  const isWipeNameMatched =
    wipeConfirmText.trim().length > 0 &&
    wipeConfirmText.trim() === state.userName.trim();

  const handleConfirmWipeAll = () => {
    if (!isWipeNameMatched) return;
    resetWithFreshUser(state.userName);
    setWipeConfirmText('');
    setWipeModalOpen(false);
  };

  const handleAddGroup = () => {
    const trimmed = newGroupName.trim();
    if (!trimmed) return;
    addPaymentGroup(trimmed);
    setNewGroupName('');
  };

  const handleSaveCategory = () => {
    const trimmed = catLabelInput.trim();
    if (!trimmed) return;
    if (editingCatId) {
      updateExpenseCategory(editingCatId, trimmed, catIconInput);
    } else {
      addExpenseCategory(trimmed, catIconInput);
    }
    setCatLabelInput('');
    setEditingCatId(null);
    setCatIconInput('cart-outline');
  };

  const handleStartEditCategory = (cat: ExpenseCategory) => {
    setEditingCatId(cat.id);
    setCatLabelInput(cat.label);
    setCatIconInput(cat.icon);
  };

  return (
    <LinearGradient
      colors={[palette.bgGradientTop, palette.bg, palette.bgGradientBottom]}
      style={styles.screen}
    >
      {isSpecialUser && (
        <GentleFlowerSnow
          isDark={palette.mode === 'dark'}
          active={activeTabIndex === 3}
        />
      )}
      <ScrollView
        ref={scrollViewRef}
        showsVerticalScrollIndicator={false}
        directionalLockEnabled
        nestedScrollEnabled
        onScrollBeginDrag={lockTabPagerDuringVerticalScroll}
        onScrollEndDrag={unlockTabPagerAfterVerticalScroll}
        onMomentumScrollEnd={unlockTabPagerAfterVerticalScroll}
        keyboardShouldPersistTaps="handled"
        onScroll={handleScroll}
        scrollEventThrottle={32}
        onTouchEnd={scheduleFocusScroll}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: Math.max(insets.top, 12) + 12,
            paddingBottom:
              keyboardHeight > 0
                ? keyboardHeight + 28
                : Math.max(insets.bottom, 12) + 79,
          },
        ]}
      >
        <View>
          <Text style={[styles.screenTitle, { color: palette.ink }]}>
            {isSpecialUser ? SPECIAL_PROFILE_TITLE : 'Profil'}
          </Text>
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
            {editingName ? (
              <View style={styles.nameEditRow}>
                <TextInput
                  value={nameDraft}
                  onChangeText={(t) => setNameDraft(t.slice(0, 28))}
                  maxLength={28}
                  autoFocus
                  placeholder="Adın (maks. 28 karakter)"
                  placeholderTextColor={palette.mutedLight}
                  returnKeyType="done"
                  onSubmitEditing={handleSaveUserName}
                  style={[
                    styles.nameEditInput,
                    {
                      backgroundColor: palette.surfaceTint,
                      borderColor: palette.blue,
                      color: palette.ink,
                    },
                  ]}
                />
                <Pressable
                  onPress={handleSaveUserName}
                  hitSlop={6}
                  style={[styles.nameEditBtn, { backgroundColor: palette.blue }]}
                >
                  <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                </Pressable>
                <Pressable
                  onPress={() => setEditingName(false)}
                  hitSlop={6}
                  style={[styles.nameEditBtn, { backgroundColor: palette.surfaceSoft }]}
                >
                  <Ionicons name="close" size={14} color={palette.muted} />
                </Pressable>
              </View>
            ) : (
              <View style={styles.nameDisplayRow}>
                <Text
                  numberOfLines={1}
                  style={[styles.userName, { color: palette.ink, flexShrink: 1 }]}
                >
                  {state.userName}
                </Text>
                <Pressable
                  onPress={handleStartEditName}
                  hitSlop={8}
                  accessibilityLabel="Kullanıcı adını düzenle"
                  style={({ pressed }) => [
                    styles.namePencilBtn,
                    { backgroundColor: palette.surfaceSoft },
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons name="create-outline" size={14} color={palette.blue} />
                </Pressable>
              </View>
            )}
            <Text style={[styles.userSub, { color: palette.muted }]}>
              {today.getFullYear()} Hedef Yılı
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

        {/* Elastic / Fuzzy Profile Search Bar (searches settings, sub-screens, FAQ & live user data) */}
        <View style={styles.searchWrap}>
          <View
            style={[
              styles.searchBar,
              cardShadow,
              {
                backgroundColor: palette.surface,
                borderColor: searchQuery.trim() ? palette.blue : palette.border,
              },
            ]}
          >
            <Ionicons name="search" size={16} color={palette.muted} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Ayar, rapor, kategori, SSS veya özellik ara..."
              placeholderTextColor={palette.mutedLight}
              returnKeyType="search"
              style={[styles.searchInput, { color: palette.ink }]}
            />
            {searchQuery.length > 0 && (
              <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
                <Ionicons name="close-circle" size={17} color={palette.mutedLight} />
              </Pressable>
            )}
          </View>

          {searchQuery.trim().length > 0 && (
            <View
              style={[
                styles.searchResultsCard,
                cardShadow,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              {searchResults.length === 0 ? (
                <Text style={[styles.searchEmptyText, { color: palette.muted }]}>
                  &ldquo;{searchQuery.trim()}&rdquo; için eşleşen ayar veya özellik bulunamadı.
                </Text>
              ) : (
                searchResults.map((res, idx) => (
                  <Pressable
                    key={res.id}
                    onPress={() => handleRunSearchResult(res)}
                    style={({ pressed }) => [
                      styles.searchResultRow,
                      idx > 0 && {
                        borderTopWidth: 1,
                        borderTopColor: separatorColor,
                      },
                      pressed && styles.pressed,
                    ]}
                  >
                    <View
                      style={[
                        styles.searchResultIcon,
                        { backgroundColor: palette.blueSoft },
                      ]}
                    >
                      <Ionicons name={res.icon} size={15} color={palette.blue} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text
                        numberOfLines={1}
                        style={[styles.searchResultTitle, { color: palette.ink }]}
                      >
                        {res.title}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={[styles.searchResultSub, { color: palette.muted }]}
                      >
                        {res.subtitle}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.searchBadge,
                        { backgroundColor: palette.surfaceSoft },
                      ]}
                    >
                      <Text style={[styles.searchBadgeText, { color: palette.inkSecondary }]}>
                        {res.badge}
                      </Text>
                    </View>
                  </Pressable>
                ))
              )}
            </View>
          )}
        </View>

        {/* Multiple Daily Reminders Card (first, directly below search) */}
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
                Günlük Hatırlatıcılar{Platform.OS === 'web' ? '' : ` (${activeRemindersCount})`}
              </Text>
            </View>
            {Platform.OS !== 'web' && (
              <Pressable
                onPress={() => {
                  setRemLabel('');
                  setRemTimeDigits('');
                  setReminderModalOpen(true);
                }}
              >
                <Text style={[styles.linkAction, { color: palette.blue }]}>+ Ekle</Text>
              </Pressable>
            )}
          </View>

          {Platform.OS === 'web' ? (
            <Text style={[styles.emptyRemText, { color: palette.muted, marginTop: 10 }]}>
              Zamanlı yerel bildirimler ve özel zil sesleri Android/iOS uygulamasında çalışır;
              web sürümü sıfır arka plan tüketimiyle tamamen çevrimdışı çalışır.
            </Text>
          ) : (
          <>
          <View style={{ gap: 8, marginTop: 12 }}>
            {state.reminders.length === 0 ? (
              <Text style={[styles.emptyRemText, { color: palette.mutedLight }]}>
                Henüz hatırlatıcı yok. Sabah veya akşam için ekleyebilirsin.
              </Text>
            ) : (
              state.reminders.map((rem) => (
                <SoftEnterView
                  key={rem.id}
                  animate={rem.id === lastAddedId}
                  style={[
                    styles.reminderRow,
                    {
                      backgroundColor: palette.surfaceTint,
                      borderColor: rem.enabled ? palette.emeraldBorder : palette.borderSoft,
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
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.remLabel,
                        { color: rem.enabled ? palette.ink : palette.mutedLight },
                      ]}
                    >
                      {rem.label}
                    </Text>
                    <View style={styles.remTargetRow}>
                      <View
                        style={[
                          styles.remTargetPill,
                          {
                            backgroundColor:
                              rem.target === 'payments'
                                ? palette.emeraldBg
                                : palette.blueSoft,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.remTargetText,
                            {
                              color:
                                rem.target === 'payments'
                                  ? palette.emerald
                                  : palette.blue,
                            },
                          ]}
                        >
                          {rem.target === 'payments' ? 'Ödeme' : 'Rutin'}
                        </Text>
                      </View>
                    </View>
                  </View>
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
                </SoftEnterView>
              ))
            )}
          </View>

          {/* Notification Sound Selector (separate for Rutinler & Cüzdan) + Test Triggers */}
          <View style={[styles.soundSection, { borderTopColor: sectionSeparatorColor }]}>
            <View style={styles.soundHeaderRow}>
              <View style={styles.settingLeft}>
                <Ionicons name="musical-notes-outline" size={15} color={palette.blue} />
                <Text style={[styles.soundLabel, { color: palette.ink }]}>
                  Ses · {activeSound.label}
                </Text>
              </View>
              <View
                style={[
                  styles.soundTargetToggle,
                  {
                    backgroundColor: palette.surfaceSoft,
                    borderColor: palette.borderSoft,
                  },
                ]}
              >
                <Pressable
                  onPress={() => setSoundTarget('habits')}
                  style={[
                    styles.soundTargetBtn,
                    soundTarget === 'habits' && { backgroundColor: palette.blue },
                  ]}
                >
                  <Text
                    style={[
                      styles.soundTargetBtnText,
                      {
                        color:
                          soundTarget === 'habits' ? '#FFFFFF' : palette.inkSecondary,
                      },
                    ]}
                  >
                    Rutin
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setSoundTarget('payments')}
                  style={[
                    styles.soundTargetBtn,
                    soundTarget === 'payments' && { backgroundColor: palette.emerald },
                  ]}
                >
                  <Text
                    style={[
                      styles.soundTargetBtnText,
                      {
                        color:
                          soundTarget === 'payments' ? '#FFFFFF' : palette.inkSecondary,
                      },
                    ]}
                  >
                    Cüzdan
                  </Text>
                </Pressable>
              </View>
            </View>

            <ScrollView
              horizontal
              nestedScrollEnabled
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.soundChipsRow}
            >
              {NOTIFICATION_SOUND_OPTIONS.map((opt) => {
                const selected = activeSound.id === opt.id;
                const activeTint =
                  soundTarget === 'payments' ? palette.emerald : palette.blue;
                return (
                  <Pressable
                    key={opt.id}
                    onPress={() => {
                      setNotificationSound(opt.id, soundTarget);
                      playNotificationSoundPreview(opt.id);
                    }}
                    style={[
                      styles.soundChip,
                      {
                        backgroundColor: selected ? activeTint : palette.surfaceSoft,
                        borderColor: selected ? activeTint : palette.borderSoft,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.soundChipLabel,
                        { color: selected ? '#FFFFFF' : palette.inkSecondary },
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {testNotifFeedback && (
              <Text style={[styles.testNotifText, { color: palette.emerald, marginTop: 4 }]}>
                {testNotifFeedback}
              </Text>
            )}

            <View style={styles.testNotifRow}>
              <Pressable
                onPress={() => handleSendTestNotif('habits')}
                style={({ pressed }) => [
                  styles.testNotifBtn,
                  {
                    flex: 1,
                    justifyContent: 'center',
                    backgroundColor: palette.blueSoft,
                    borderColor: palette.borderSoft,
                  },
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons name="sparkles-outline" size={13} color={palette.blue} />
                <Text style={[styles.testNotifText, { color: palette.blue }]}>
                  Test: Rutin Bildirimi
                </Text>
              </Pressable>
              <Pressable
                onPress={() => handleSendTestNotif('payments')}
                style={({ pressed }) => [
                  styles.testNotifBtn,
                  {
                    flex: 1,
                    justifyContent: 'center',
                    backgroundColor: palette.emeraldBg,
                    borderColor: palette.emeraldBorder,
                  },
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons name="wallet-outline" size={13} color={palette.emerald} />
                <Text style={[styles.testNotifText, { color: palette.emerald }]}>
                  Test: Ödeme Bildirimi
                </Text>
              </Pressable>
            </View>
          </View>
          </>
          )}
        </View>

        {/* Appearance & App Settings — Clean Hub with Zincir / Cüzdan / Takvim / SSS sub-screens */}
        <View
          style={[
            styles.card,
            cardShadow,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Text style={[styles.cardTitle, { color: palette.ink }]}>Görünüm & Ayarlar</Text>

          <Pressable
            onPress={handleSmoothThemeToggle}
            accessibilityRole="switch"
            accessibilityState={{ checked: darkSwitchVisual }}
            style={({ pressed }) => [styles.infoRow, pressed && styles.pressed]}
          >
            <View style={styles.settingLeft}>
              <Ionicons
                name={darkSwitchVisual ? 'moon' : 'sunny'}
                size={16}
                color={palette.blue}
              />
              <Text style={[styles.infoLabel, { color: palette.ink }]}>Koyu Tema</Text>
            </View>
            <SoftToggle
              value={darkSwitchVisual}
              activeColor={palette.blue}
              inactiveColor={palette.border}
            />
          </Pressable>

          <Pressable
            onPress={() => setCurrencyModalOpen(true)}
            style={({ pressed }) => [
              styles.infoRow,
              { borderTopWidth: 1, borderTopColor: separatorColor },
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.settingLeft}>
              <Ionicons name="cash-outline" size={16} color={palette.blue} />
              <Text style={[styles.infoLabel, { color: palette.ink }]}>Para Birimi</Text>
            </View>
            <View style={styles.currencyValueWrap}>
              <View style={[styles.currencyPill, { backgroundColor: palette.blueSoft }]}>
                <Text style={[styles.currencyPillText, { color: palette.blue }]}>
                  {activeCurrency.code} ({activeCurrency.symbol})
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={15} color={palette.muted} />
            </View>
          </Pressable>

          {/* Zincir Hub Row */}
          <Pressable
            onPress={() => setZincirHubOpen(true)}
            style={({ pressed }) => [
              styles.infoRow,
              { borderTopWidth: 1, borderTopColor: separatorColor },
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.settingLeft}>
              <Ionicons name="link-outline" size={17} color={palette.blue} />
              <Text style={[styles.infoLabel, { color: palette.ink }]}>Zincir</Text>
            </View>
            <View style={styles.currencyValueWrap}>
              <Text style={[styles.infoValue, { color: palette.muted }]}>
                %{stats.consistencyPct} · {remainingFreezesThisMonth}/2 mola
              </Text>
              <Ionicons name="chevron-forward" size={15} color={palette.muted} />
            </View>
          </Pressable>

          {/* Cüzdan Hub Row */}
          <Pressable
            onPress={() => setCuzdanHubOpen(true)}
            style={({ pressed }) => [
              styles.infoRow,
              { borderTopWidth: 1, borderTopColor: separatorColor },
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.settingLeft}>
              <Ionicons name="wallet-outline" size={17} color={palette.blue} />
              <Text style={[styles.infoLabel, { color: palette.ink }]}>Cüzdan</Text>
            </View>
            <View style={styles.currencyValueWrap}>
              <Text
                style={[
                  styles.infoValue,
                  { color: thisMonthNetBalance < 0 ? palette.rose : palette.muted },
                ]}
              >
                {formatCurrency(thisMonthNetBalance, state.currency)}
              </Text>
              <Ionicons name="chevron-forward" size={15} color={palette.muted} />
            </View>
          </Pressable>

          {/* Takvim Settings Row */}
          <Pressable
            onPress={() => setCalFilterMode('habits')}
            style={({ pressed }) => [
              styles.infoRow,
              { borderTopWidth: 1, borderTopColor: separatorColor },
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.settingLeft}>
              <Ionicons name="calendar-outline" size={17} color={palette.blue} />
              <Text style={[styles.infoLabel, { color: palette.ink }]}>Takvim</Text>
            </View>
            <View style={styles.currencyValueWrap}>
              <Text
                style={[
                  styles.infoValue,
                  { color: totalHiddenCalCount > 0 ? palette.amberText : palette.muted },
                ]}
              >
                {totalHiddenCalCount > 0 ? `${totalHiddenCalCount} gizli` : 'Tümü görünür'}
              </Text>
              <Ionicons name="chevron-forward" size={15} color={palette.muted} />
            </View>
          </Pressable>

          {/* FAQ (SSS) Row */}
          <Pressable
            onPress={() => {
              setFaqFocusId(null);
              setFaqModalOpen(true);
            }}
            style={({ pressed }) => [
              styles.infoRow,
              { borderTopWidth: 1, borderTopColor: separatorColor },
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.settingLeft}>
              <Ionicons name="chatbubble-ellipses-outline" size={16} color={palette.blue} />
              <Text style={[styles.infoLabel, { color: palette.ink }]}>
                Sıkça Sorulan Sorular (SSS)
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={15} color={palette.muted} />
          </Pressable>

          {/* Usage Guide Row */}
          <Pressable
            onPress={() => setUsageGuideOpen(true)}
            style={({ pressed }) => [
              styles.infoRow,
              { borderTopWidth: 1, borderTopColor: separatorColor },
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.settingLeft}>
              <Ionicons name="book-outline" size={17} color={palette.blue} />
              <Text style={[styles.infoLabel, { color: palette.ink }]}>
                Kullanım Rehberi
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={15} color={palette.muted} />
          </Pressable>
        </View>

        {/* Offline JSON Backup & Restore Card */}
        <View
          style={[
            styles.card,
            cardShadow,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={styles.backupHeader}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.cardTitle, { color: palette.ink }]}>
                Veri Yedekleme (Çevrimdışı)
              </Text>
              <Text style={[styles.backupSub, { color: palette.muted }]}>
                Tüm verilerini tek .json dosyasına kaydet veya yedekten geri yükle.
              </Text>
              <View style={styles.backupStatusRow}>
                <View
                  style={[
                    styles.backupStatusDot,
                    {
                      backgroundColor: backupAgeInfo.stale
                        ? palette.amberText
                        : state.lastBackupAt
                        ? palette.emerald
                        : palette.mutedLight,
                    },
                  ]}
                />
                <Text
                  style={[
                    styles.backupStatusText,
                    {
                      color: backupAgeInfo.stale ? palette.amberText : palette.muted,
                    },
                  ]}
                >
                  {backupAgeInfo.label}
                  {backupAgeInfo.stale ? ' · Yeni yedek önerilir' : ''}
                </Text>
              </View>
            </View>
            {backupFeedback && (
              <View style={[styles.backupToastPill, { backgroundColor: palette.emeraldBg }]}>
                <Text style={[styles.backupToastText, { color: palette.emerald }]}>
                  {backupFeedback}
                </Text>
              </View>
            )}
          </View>

          <View style={styles.backupBtnRow}>
            <Pressable
              onPress={handleExportBackup}
              style={({ pressed }) => [
                styles.backupBtn,
                {
                  backgroundColor: palette.blueSoft,
                  borderColor: palette.borderSoft,
                },
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="share-outline" size={16} color={palette.blue} />
              <Text style={[styles.backupBtnText, { color: palette.blue }]}>
                Dışa Aktar
              </Text>
            </Pressable>

            <Pressable
              onPress={handleImportBackup}
              style={({ pressed }) => [
                styles.backupBtn,
                {
                  backgroundColor: palette.surfaceTint,
                  borderColor: palette.border,
                },
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="folder-open-outline" size={16} color={palette.ink} />
              <Text style={[styles.backupBtnText, { color: palette.ink }]}>
                Geri Yükle
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Destructive Actions: Demo Reset (red border) + Wipe All Data (solid red with username confirm) */}
        <View style={styles.dangerActionsWrap}>
          <Pressable
            onPress={() => {
              setFreshName(state.userName);
              setResetModalOpen(true);
            }}
            style={({ pressed }) => [
              styles.resetBtn,
              {
                backgroundColor: palette.surface,
                borderColor: palette.rose,
                borderWidth: 1.4,
              },
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.resetBtnText, { color: palette.rose }]}>
              Demo Verilerini Sil
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              setWipeConfirmText('');
              setWipeModalOpen(true);
            }}
            style={({ pressed }) => [
              styles.resetBtn,
              {
                backgroundColor: palette.rose,
                borderColor: palette.rose,
              },
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.resetBtnText, { color: '#FFFFFF' }]}>
              Bütün Verileri Temizle
            </Text>
          </Pressable>
        </View>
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

        <SoftSegmentedControl
          options={REMINDER_TARGET_OPTIONS}
          value={remTarget}
          onChange={setRemTarget}
          fontSize={12.5}
          verticalPadding={8}
          style={{ marginBottom: 12 }}
        />

        <View style={styles.presetRow}>
          {REMINDER_PRESETS.map((p) => {
            const active = remLabel === p.label && remTimeDigits === p.digits;
            return (
              <Pressable
                key={p.label}
                onPress={() => {
                  setRemLabel(p.label);
                  setRemTimeDigits(p.digits);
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
          <View style={{ flex: 1.35 }}>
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
            <Pressable
              onPress={() => timeInputRef.current?.focus()}
              style={[
                styles.timeBox,
                {
                  backgroundColor: palette.surfaceTint,
                  borderColor: timeFocused ? palette.blue : palette.border,
                },
              ]}
            >
              <TextInput
                ref={timeInputRef}
                value={remTimeDigits}
                onChangeText={(txt) =>
                  setRemTimeDigits((prev) => sanitizeTimeDigits(txt, prev))
                }
                onFocus={() => setTimeFocused(true)}
                onBlur={() => setTimeFocused(false)}
                keyboardType="number-pad"
                maxLength={4}
                caretHidden
                contextMenuHidden
                style={styles.hiddenTimeInput}
              />
              <View style={styles.timeDigitsRow} pointerEvents="none">
                {[0, 1].map((idx) => {
                  const d = remTimeDigits[idx];
                  const isActiveSlot = timeFocused && remTimeDigits.length === idx;
                  return (
                    <Text
                      key={`h_${idx}`}
                      rawAndroidText
                      style={[
                        styles.timeDigitChar,
                        { color: d !== undefined ? palette.blue : palette.mutedLight },
                        isActiveSlot && {
                          borderBottomWidth: 2,
                          borderBottomColor: palette.blue,
                        },
                      ]}
                    >
                      {d ?? (idx === 0 ? '0' : '9')}
                    </Text>
                  );
                })}
                <Text
                  rawAndroidText
                  style={[
                    styles.timeColon,
                    { color: remTimeDigits.length >= 2 ? palette.blue : palette.mutedLight },
                  ]}
                >
                  :
                </Text>
                {[2, 3].map((idx) => {
                  const d = remTimeDigits[idx];
                  const isActiveSlot = timeFocused && remTimeDigits.length === idx;
                  return (
                    <Text
                      key={`m_${idx}`}
                      rawAndroidText
                      style={[
                        styles.timeDigitChar,
                        { color: d !== undefined ? palette.blue : palette.mutedLight },
                        isActiveSlot && {
                          borderBottomWidth: 2,
                          borderBottomColor: palette.blue,
                        },
                      ]}
                    >
                      {d ?? '0'}
                    </Text>
                  );
                })}
              </View>
              {remTimeDigits.length > 0 && (
                <Pressable
                  accessibilityLabel="Saati temizle"
                  onPress={() => {
                    setRemTimeDigits('');
                    timeInputRef.current?.focus();
                  }}
                  hitSlop={8}
                  style={styles.timeClearBtn}
                >
                  <Ionicons name="close-circle" size={16} color={palette.mutedLight} />
                </Pressable>
              )}
            </Pressable>
          </View>
        </View>

        <Pressable
          onPress={handleSaveReminder}
          disabled={!isReminderTimeComplete}
          style={({ pressed }) => [
            styles.submitBtn,
            {
              backgroundColor: palette.blue,
              opacity: isReminderTimeComplete ? 1 : 0.45,
            },
            pressed && isReminderTimeComplete && styles.pressed,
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

      {/* Wipe All Data Confirmation Modal (requires typing exact userName) */}
      <SoftSheetModal
        visible={wipeModalOpen}
        onClose={() => setWipeModalOpen(false)}
      >
        <View style={styles.modalHeader}>
          <Text style={[styles.modalTitle, { color: palette.rose }]}>
            Bütün Verileri Temizle
          </Text>
          <Pressable
            onPress={() => setWipeModalOpen(false)}
            style={[styles.closeBtn, { backgroundColor: palette.surfaceSoft }]}
          >
            <Ionicons name="close" size={18} color={palette.muted} />
          </Pressable>
        </View>

        <Text style={[styles.modalDesc, { color: palette.muted }]}>
          Tüm alışkanlıkların, zincir geçmişin, harcamaların, hedeflerin ve hatırlatıcıların kalıcı olarak silinecek.
        </Text>

        <View
          style={[
            styles.confirmNameBox,
            {
              backgroundColor: palette.roseSoft,
              borderColor: palette.rose,
            },
          ]}
        >
          <Text style={[styles.confirmNameHint, { color: palette.muted }]}>
            Onaylamak için kullanıcı adını aşağıya birebir yaz:
          </Text>
          <Text style={[styles.confirmNameTarget, { color: palette.rose }]}>
            {state.userName}
          </Text>
        </View>

        <TextInput
          value={wipeConfirmText}
          onChangeText={setWipeConfirmText}
          placeholder={state.userName}
          placeholderTextColor={palette.mutedLight}
          autoCorrect={false}
          returnKeyType="done"
          onSubmitEditing={handleConfirmWipeAll}
          style={[
            styles.input,
            {
              backgroundColor: palette.surfaceTint,
              borderColor: isWipeNameMatched ? palette.rose : palette.border,
              color: palette.ink,
            },
          ]}
        />

        <Pressable
          disabled={!isWipeNameMatched}
          onPress={handleConfirmWipeAll}
          style={({ pressed }) => [
            styles.submitBtn,
            {
              backgroundColor: palette.rose,
              opacity: isWipeNameMatched ? 1 : 0.4,
            },
            pressed && isWipeNameMatched && styles.pressed,
          ]}
        >
          <Text style={styles.submitText}>Evet, Bütün Verileri Sil</Text>
        </Pressable>
      </SoftSheetModal>
      {/* Dedicated Zincir Hub Modal */}
      <SoftSheetModal
        visible={zincirHubOpen}
        onClose={() => setZincirHubOpen(false)}
      >
        <View style={styles.modalHeader}>
          <View style={styles.settingLeft}>
            <Ionicons name="link-outline" size={18} color={palette.blue} />
            <Text style={[styles.modalTitle, { color: palette.ink }]}>Zincir</Text>
          </View>
          <Pressable
            onPress={() => setZincirHubOpen(false)}
            style={[styles.closeBtn, { backgroundColor: palette.surfaceSoft }]}
          >
            <Ionicons name="close" size={18} color={palette.muted} />
          </Pressable>
        </View>

        <View style={styles.infoRow}>
          <Text style={[styles.infoLabel, { color: palette.ink }]}>İstikrar Oranı (30g)</Text>
          <Text style={[styles.infoValue, { color: palette.emerald }]}>
            %{stats.consistencyPct}
          </Text>
        </View>
        <View style={[styles.infoRow, { borderTopWidth: 1, borderTopColor: separatorColor }]}>
          <Text style={[styles.infoLabel, { color: palette.ink }]}>Aktif / En Uzun Seri</Text>
          <Text style={[styles.infoValue, { color: palette.blue }]}>
            {stats.streak}g · En iyi {stats.bestStreak}g
          </Text>
        </View>
        <View style={[styles.infoRow, { borderTopWidth: 1, borderTopColor: separatorColor }]}>
          <Text style={[styles.infoLabel, { color: palette.ink }]}>Aylık Mola Hakkı</Text>
          <Text style={[styles.infoValue, { color: '#0891B2' }]}>
            {remainingFreezesThisMonth} / 2 kalan
          </Text>
        </View>

        <Pressable
          onPress={() => {
            setZincirHubOpen(false);
            setCalFilterMode('habits');
          }}
          style={({ pressed }) => [
            styles.infoRow,
            { borderTopWidth: 1, borderTopColor: separatorColor },
            pressed && styles.pressed,
          ]}
        >
          <View style={styles.settingLeft}>
            <Ionicons name="eye-off-outline" size={16} color={palette.blue} />
            <Text style={[styles.infoLabel, { color: palette.ink }]}>
              Takvimde Gösterilen Zincirler
            </Text>
          </View>
          <View style={styles.currencyValueWrap}>
            <Text
              style={[
                styles.infoValue,
                { color: hiddenCalHabitsCount > 0 ? palette.amberText : palette.muted },
              ]}
            >
              {hiddenCalHabitsCount > 0 ? `${hiddenCalHabitsCount} gizli` : 'Tümü'}
            </Text>
            <Ionicons name="chevron-forward" size={15} color={palette.muted} />
          </View>
        </Pressable>

        <Pressable
          onPress={() => {
            setZincirHubOpen(false);
            setScoreGuideOpen(true);
          }}
          style={({ pressed }) => [
            styles.infoRow,
            { borderTopWidth: 1, borderTopColor: separatorColor },
            pressed && styles.pressed,
          ]}
        >
          <View style={styles.settingLeft}>
            <Ionicons name="help-circle-outline" size={16} color={palette.blue} />
            <Text style={[styles.infoLabel, { color: palette.ink }]}>
              Zincir Skoru Nasıl Hesaplanır?
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={15} color={palette.muted} />
        </Pressable>

        <View
          style={[
            styles.reportFooterWrap,
            { borderTopWidth: 1.2, borderTopColor: sectionSeparatorColor },
          ]}
        >
          <Pressable
            onPress={() => {
              setZincirHubOpen(false);
              setChainReportOpen(true);
            }}
            style={({ pressed }) => [
              styles.walletSummaryBtn,
              { backgroundColor: palette.blueSoft, borderColor: palette.border },
              pressed && styles.pressed,
            ]}
          >
            <View style={[styles.walletSummaryIcon, { backgroundColor: palette.blue }]}>
              <Ionicons name="stats-chart-outline" size={16} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.infoLabel, { color: palette.ink }]}>
                Zincir Raporu & Analiz
              </Text>
              <Text style={[styles.walletSummarySub, { color: palette.muted }]}>
                35 günlük ritim haritası, alışkanlık oranı ve hedef arşivi
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={palette.blue} />
          </Pressable>
        </View>
      </SoftSheetModal>

      {/* Dedicated Cüzdan Hub Modal */}
      <SoftSheetModal
        visible={cuzdanHubOpen}
        onClose={() => setCuzdanHubOpen(false)}
      >
        <View style={styles.modalHeader}>
          <View style={styles.settingLeft}>
            <Ionicons name="wallet-outline" size={18} color={palette.blue} />
            <Text style={[styles.modalTitle, { color: palette.ink }]}>Cüzdan</Text>
          </View>
          <Pressable
            onPress={() => setCuzdanHubOpen(false)}
            style={[styles.closeBtn, { backgroundColor: palette.surfaceSoft }]}
          >
            <Ionicons name="close" size={18} color={palette.muted} />
          </Pressable>
        </View>

        <View style={styles.infoRow}>
          <Text style={[styles.infoLabel, { color: palette.ink }]}>Bu Ay Net Kalan</Text>
          <Text
            style={[
              styles.infoValue,
              { color: thisMonthNetBalance < 0 ? palette.rose : palette.blue },
            ]}
          >
            {formatCurrency(thisMonthNetBalance, state.currency)}
          </Text>
        </View>
        <View style={[styles.infoRow, { borderTopWidth: 1, borderTopColor: separatorColor }]}>
          <Text style={[styles.infoLabel, { color: palette.ink }]}>
            Sabit Aylık Giderler ({state.recurringPayments.filter((r) => r.amount > 0 && !isRecurringIncome(r)).length})
          </Text>
          <Text style={[styles.infoValue, { color: palette.inkSecondary }]}>
            {formatCurrency(recurringExpenseMonthly, state.currency)}
          </Text>
        </View>
        <View style={[styles.infoRow, { borderTopWidth: 1, borderTopColor: separatorColor }]}>
          <Text style={[styles.infoLabel, { color: palette.ink }]}>Toplam Birikim</Text>
          <Text style={[styles.infoValue, { color: palette.emerald }]}>
            {formatCurrency(savingsSummary.totalSaved, state.currency)}
          </Text>
        </View>
        <View style={[styles.infoRow, { borderTopWidth: 1, borderTopColor: separatorColor }]}>
          <Text style={[styles.infoLabel, { color: palette.ink }]}>Aktif Birikim Hedefi</Text>
          <Text style={[styles.infoValue, { color: palette.inkSecondary }]}>
            {savingsSummary.active} aktif
            {savingsSummary.completed > 0 ? ` · ${savingsSummary.completed} tamam` : ''}
          </Text>
        </View>

        <View
          style={[
            styles.groupsSection,
            { borderTopWidth: 1.2, borderTopColor: sectionSeparatorColor },
          ]}
        >
          <SavingsGoalsCard
            goals={state.savingsGoals ?? []}
            currencySymbol={activeCurrency.symbol}
            lastAddedId={lastAddedId}
            palette={palette}
            cardShadow={cardShadow}
            fmtMoney={fmtMoney}
            showCompleted
            embedded
            onAdd={addSavingsGoal}
            onDeposit={depositSavingsGoal}
            onUpdate={updateSavingsGoal}
            onDelete={deleteSavingsGoal}
          />
        </View>

        <View
          style={[
            styles.groupsSection,
            { borderTopWidth: 1.2, borderTopColor: sectionSeparatorColor },
          ]}
        >
          <View style={styles.catHeaderRow}>
            <View style={styles.settingLeft}>
              <Ionicons name="layers-outline" size={16} color={palette.blue} />
              <Text style={[styles.infoLabel, { color: palette.ink }]}>
                Üst Ödeme Grupları ({state.paymentGroups.length})
              </Text>
            </View>
            <Pressable
              onPress={() => setPaymentGroupsExpanded((v) => !v)}
              hitSlop={8}
              style={({ pressed }) => [
                styles.catExpandBtn,
                { backgroundColor: palette.blueSoft, borderColor: palette.borderSoft },
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.catExpandText, { color: palette.blue }]}>
                {paymentGroupsExpanded ? 'Daralt' : 'Düzenle'}
              </Text>
              <Ionicons
                name={paymentGroupsExpanded ? 'chevron-up' : 'chevron-down'}
                size={13}
                color={palette.blue}
              />
            </Pressable>
          </View>

          {state.paymentGroups.length > 0 && (
            <View style={!paymentGroupsExpanded && styles.catCollapsedWrap}>
              <View style={styles.groupsWrap}>
                {state.paymentGroups.map((group) => (
                  <View
                    key={group}
                    style={[
                      styles.groupChip,
                      { backgroundColor: palette.blueSoft, borderColor: palette.border },
                    ]}
                  >
                    <Text style={[styles.groupChipText, { color: palette.blue }]}>
                      {group}
                    </Text>
                    {paymentGroupsExpanded && (
                      <Pressable
                        onPress={() => deletePaymentGroup(group)}
                        hitSlop={6}
                        accessibilityLabel={`${group} grubunu sil`}
                      >
                        <Ionicons name="close" size={13} color={palette.blue} />
                      </Pressable>
                    )}
                  </View>
                ))}
              </View>
              {!paymentGroupsExpanded && state.paymentGroups.length > 4 && (
                <Pressable
                  onPress={() => setPaymentGroupsExpanded(true)}
                  style={styles.catFadeOverlay}
                >
                  <LinearGradient
                    pointerEvents="none"
                    colors={catFadeColors}
                    locations={[0, 0.55, 1]}
                    style={StyleSheet.absoluteFill}
                  />
                </Pressable>
              )}
            </View>
          )}

          {paymentGroupsExpanded && (
            <>
              <Text style={[styles.groupsHint, { color: palette.muted }]}>
                Düzenli işlem eklerken seçebileceğin platform grupları (YouTube, Apple vb.)
              </Text>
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
            </>
          )}
        </View>

        <View
          style={[
            styles.groupsSection,
            { borderTopWidth: 1.2, borderTopColor: sectionSeparatorColor },
          ]}
        >
          <View style={styles.catHeaderRow}>
            <View style={styles.settingLeft}>
              <Ionicons name="pricetags-outline" size={16} color={palette.blue} />
              <Text style={[styles.infoLabel, { color: palette.ink }]}>
                Harcama Kategorileri ({expenseCategories.length})
              </Text>
            </View>
            <Pressable
              onPress={() => setCategoriesExpanded((v) => !v)}
              hitSlop={8}
              style={({ pressed }) => [
                styles.catExpandBtn,
                { backgroundColor: palette.blueSoft, borderColor: palette.borderSoft },
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.catExpandText, { color: palette.blue }]}>
                {categoriesExpanded ? 'Daralt' : 'Düzenle'}
              </Text>
              <Ionicons
                name={categoriesExpanded ? 'chevron-up' : 'chevron-down'}
                size={13}
                color={palette.blue}
              />
            </Pressable>
          </View>

          <View style={!categoriesExpanded && styles.catCollapsedWrap}>
            <View style={styles.groupsWrap}>
              {expenseCategories.map((cat) => {
                const isEditing = editingCatId === cat.id;
                return (
                  <View
                    key={cat.id}
                    style={[
                      styles.groupChip,
                      {
                        backgroundColor: isEditing ? palette.blue : palette.surfaceTint,
                        borderColor: isEditing ? palette.blue : palette.border,
                      },
                    ]}
                  >
                    <Pressable
                      onPress={() => {
                        if (!categoriesExpanded) {
                          setCategoriesExpanded(true);
                          handleStartEditCategory(cat);
                          return;
                        }
                        if (isEditing) {
                          setEditingCatId(null);
                          setCatLabelInput('');
                        } else {
                          handleStartEditCategory(cat);
                        }
                      }}
                      style={styles.catChipTap}
                    >
                      <Ionicons
                        name={cat.icon}
                        size={13}
                        color={isEditing ? '#FFFFFF' : palette.blue}
                      />
                      <Text
                        style={[
                          styles.groupChipText,
                          { color: isEditing ? '#FFFFFF' : palette.ink },
                        ]}
                      >
                        {cat.label}
                      </Text>
                    </Pressable>
                    {categoriesExpanded && expenseCategories.length > 1 && (
                      <Pressable
                        onPress={() => {
                          if (editingCatId === cat.id) {
                            setEditingCatId(null);
                            setCatLabelInput('');
                          }
                          deleteExpenseCategory(cat.id);
                        }}
                        hitSlop={6}
                        accessibilityLabel={`${cat.label} kategorisini sil`}
                      >
                        <Ionicons
                          name="close"
                          size={13}
                          color={isEditing ? '#FFFFFF' : palette.muted}
                        />
                      </Pressable>
                    )}
                  </View>
                );
              })}
            </View>
            {!categoriesExpanded && (
              <Pressable
                onPress={() => setCategoriesExpanded(true)}
                style={styles.catFadeOverlay}
              >
                <LinearGradient
                  pointerEvents="none"
                  colors={catFadeColors}
                  locations={[0, 0.55, 1]}
                  style={StyleSheet.absoluteFill}
                />
              </Pressable>
            )}
          </View>

          {categoriesExpanded && (
            <>
              <Text style={[styles.groupsHint, { color: palette.muted }]}>
                Düzenlemek için kategoriye dokun, ikon seçip yeni kategori ekle.
              </Text>
              <ScrollView
                horizontal
                nestedScrollEnabled
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.iconPickerRow}
              >
                {CATEGORY_ICON_CHOICES.map((iconName) => {
                  const selected = catIconInput === iconName;
                  return (
                    <Pressable
                      key={iconName}
                      onPress={() => setCatIconInput(iconName)}
                      style={[
                        styles.iconPickBtn,
                        {
                          backgroundColor: selected ? palette.blue : palette.surfaceSoft,
                          borderColor: selected ? palette.blue : palette.borderSoft,
                        },
                      ]}
                    >
                      <Ionicons
                        name={iconName}
                        size={15}
                        color={selected ? '#FFFFFF' : palette.inkSecondary}
                      />
                    </Pressable>
                  );
                })}
              </ScrollView>
              <View style={styles.addGroupRow}>
                <TextInput
                  value={catLabelInput}
                  onChangeText={setCatLabelInput}
                  placeholder={
                    editingCatId
                      ? 'Kategori adını güncelle...'
                      : 'Örn: Spor, Eğitim, Evcil...'
                  }
                  placeholderTextColor={palette.mutedLight}
                  returnKeyType="done"
                  onSubmitEditing={handleSaveCategory}
                  style={[
                    styles.addGroupInput,
                    {
                      backgroundColor: palette.surfaceTint,
                      borderColor: editingCatId ? palette.blue : palette.border,
                      color: palette.ink,
                    },
                  ]}
                />
                <Pressable
                  onPress={handleSaveCategory}
                  style={({ pressed }) => [
                    styles.addGroupBtn,
                    {
                      backgroundColor: palette.blue,
                      opacity: catLabelInput.trim() ? 1 : 0.45,
                    },
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons
                    name={editingCatId ? 'checkmark' : 'add'}
                    size={16}
                    color="#FFFFFF"
                  />
                  <Text style={styles.addGroupBtnText}>
                    {editingCatId ? 'Kaydet' : 'Ekle'}
                  </Text>
                </Pressable>
              </View>
            </>
          )}
        </View>

        <View
          style={[
            styles.reportFooterWrap,
            { borderTopWidth: 1.2, borderTopColor: sectionSeparatorColor },
          ]}
        >
          <Pressable
            onPress={() => {
              setCuzdanHubOpen(false);
              setWalletSummaryOpen(true);
            }}
            style={({ pressed }) => [
              styles.walletSummaryBtn,
              { backgroundColor: palette.blueSoft, borderColor: palette.border },
              pressed && styles.pressed,
            ]}
          >
            <View style={[styles.walletSummaryIcon, { backgroundColor: palette.blue }]}>
              <Ionicons name="pie-chart-outline" size={16} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.infoLabel, { color: palette.ink }]}>
                Cüzdan Özeti & Grafik
              </Text>
              <Text style={[styles.walletSummarySub, { color: palette.muted }]}>
                Pasta grafik, kategori dağılımı ve tüm hareketler
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={palette.blue} />
          </Pressable>
        </View>
      </SoftSheetModal>

      <ChainReportModal
        visible={chainReportOpen}
        onClose={() => setChainReportOpen(false)}
      />

      <WalletSummaryModal
        visible={walletSummaryOpen}
        onClose={() => setWalletSummaryOpen(false)}
      />

      <CalendarVisibilityModal
        visible={calFilterMode !== null}
        mode={calFilterMode ?? 'habits'}
        showModeTabs
        onClose={() => setCalFilterMode(null)}
      />

      <FaqModal
        visible={faqModalOpen}
        initialOpenId={faqFocusId}
        onClose={() => setFaqModalOpen(false)}
      />

      {/* Chain Score Calculation Guide Modal */}
      <SoftSheetModal
        visible={scoreGuideOpen}
        onClose={() => setScoreGuideOpen(false)}
      >
        <View style={{ gap: 12 }}>
          <View style={styles.modalHeader}>
            <Text style={[styles.modalTitle, { color: palette.ink }]}>
              Zincir Skoru Rehberi
            </Text>
            <Pressable
              onPress={() => setScoreGuideOpen(false)}
              style={[styles.closeBtn, { backgroundColor: palette.surfaceSoft }]}
            >
              <Ionicons name="close" size={18} color={palette.muted} />
            </Pressable>
          </View>

          <Text style={[styles.modalDesc, { color: palette.muted, marginBottom: 0 }]}>
            Zincir Skoru 0 ile 100 arasında hesaplanır ve iki temel bileşenin toplamından
            oluşur:
          </Text>

          <View
            style={[
              styles.guideCard,
              { backgroundColor: palette.surfaceTint, borderColor: palette.border },
            ]}
          >
            <View style={styles.guideCardHead}>
              <Text style={[styles.guideCardTitle, { color: palette.ink }]}>
                1. Son 30 Günlük İstikrar
              </Text>
              <View style={[styles.guideBadge, { backgroundColor: palette.blueSoft }]}>
                <Text style={[styles.guideBadgeText, { color: palette.blue }]}>
                  En fazla 80 puan
                </Text>
              </View>
            </View>
            <Text style={[styles.guideCardBody, { color: palette.muted }]}>
              Son 30 gündeki günlük tamamlanma oranlarının ortalaması 80 ile çarpılır.
              Haftalık ve aylık rutinleri tamamladığın güne ekstra artı katkı sağlar,
              yapmadığın diğer günleri düşürmez.
            </Text>
          </View>

          <View
            style={[
              styles.guideCard,
              { backgroundColor: palette.surfaceTint, borderColor: palette.border },
            ]}
          >
            <View style={styles.guideCardHead}>
              <Text style={[styles.guideCardTitle, { color: palette.ink }]}>
                2. Aktif Seri Bonusu
              </Text>
              <View style={[styles.guideBadge, { backgroundColor: palette.emeraldBg }]}>
                <Text style={[styles.guideBadgeText, { color: palette.emerald }]}>
                  En fazla 20 puan
                </Text>
              </View>
            </View>
            <Text style={[styles.guideCardBody, { color: palette.muted }]}>
              Günlük hedeflerinin en az %50&apos;sini tamamladığın her ardışık gün serini
              büyütür. 21 günlük kesintisiz seride tam +20 bonus puana ulaşırsın.
            </Text>
          </View>

          <View
            style={[
              styles.guideCard,
              { backgroundColor: palette.surfaceTint, borderColor: palette.border },
            ]}
          >
            <Text style={[styles.guideCardTitle, { color: palette.ink, marginBottom: 6 }]}>
              Halka Durumları
            </Text>
            <View style={styles.legendList}>
              <View style={styles.legendRow}>
                <View style={[styles.legendDot, { backgroundColor: palette.emerald }]} />
                <Text style={[styles.guideCardBody, { color: palette.inkSecondary, flex: 1 }]}>
                  <Text style={{ fontFamily: FONTS.bodyBold }}>Yeşil halka:</Text> Günlük hedeflerin
                  %75 ve üzeri tamamlandı.
                </Text>
              </View>
              <View style={styles.legendRow}>
                <View style={[styles.legendDot, { backgroundColor: palette.blue }]} />
                <Text style={[styles.guideCardBody, { color: palette.inkSecondary, flex: 1 }]}>
                  <Text style={{ fontFamily: FONTS.bodyBold }}>Mavi halka:</Text> Kısmi ilerleme
                  (%1–%74).
                </Text>
              </View>
              <View style={styles.legendRow}>
                <View style={[styles.legendDot, { backgroundColor: palette.rose }]} />
                <Text style={[styles.guideCardBody, { color: palette.inkSecondary, flex: 1 }]}>
                  <Text style={{ fontFamily: FONTS.bodyBold }}>Kırık kırmızı halka:</Text> Geçmiş
                  günde hiç tamamlanma yapılmadı (%0) — zincir koptu.
                </Text>
              </View>
            </View>
          </View>
        </View>
      </SoftSheetModal>
      {/* Currency Selector Soft Modal */}
      <SoftSheetModal
        visible={currencyModalOpen}
        onClose={() => setCurrencyModalOpen(false)}
      >
        <View style={styles.modalHeader}>
          <Text style={[styles.modalTitle, { color: palette.ink }]}>Para Birimi Seç</Text>
          <Pressable
            onPress={() => setCurrencyModalOpen(false)}
            style={[styles.closeBtn, { backgroundColor: palette.surfaceSoft }]}
          >
            <Ionicons name="close" size={18} color={palette.muted} />
          </Pressable>
        </View>

        <View style={styles.currencyList}>
          {CURRENCY_OPTIONS.map((opt) => {
            const selected = opt.code === activeCurrency.code;
            return (
              <Pressable
                key={opt.code}
                onPress={() => {
                  setCurrency(opt.code);
                  setCurrencyModalOpen(false);
                }}
                style={({ pressed }) => [
                  styles.currencyOptionRow,
                  {
                    backgroundColor: selected ? palette.blueSoft : palette.surfaceTint,
                    borderColor: selected ? palette.blue : palette.borderSoft,
                  },
                  pressed && styles.pressed,
                ]}
              >
                <View
                  style={[
                    styles.currencySymbolBox,
                    {
                      backgroundColor: selected ? palette.blue : palette.surfaceSoft,
                    },
                  ]}
                >
                  <Text
                    rawAndroidText
                    style={[
                      styles.currencySymbolText,
                      {
                        color: selected ? '#FFFFFF' : palette.blue,
                        fontSize: opt.symbol.length > 2 ? 10 : 14,
                      },
                    ]}
                  >
                    {opt.symbol}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.currencyOptionCode, { color: palette.ink }]}>
                    {opt.code}
                  </Text>
                  <Text style={[styles.currencyOptionName, { color: palette.muted }]}>
                    {opt.name}
                  </Text>
                </View>
                {selected && (
                  <Ionicons name="checkmark-circle" size={20} color={palette.blue} />
                )}
              </Pressable>
            );
          })}
        </View>
      </SoftSheetModal>

      {/* Replayable Usage Guide (4 Screen Summary Cards) */}
      <OnboardingGuide
        visible={usageGuideOpen}
        mode="guide"
        onComplete={() => setUsageGuideOpen(false)}
        onClose={() => setUsageGuideOpen(false)}
      />
    </LinearGradient>
  );
});

export default function ProfileScreen() {
  const store = useFocusedStore(3);
  return <ProfileScreenContent store={store} />;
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
    fontSize: 27,
    fontFamily: FONTS.pageTitle,
    letterSpacing: -0.5,
  },
  screenSubtitle: {
    fontSize: 13,
    fontFamily: FONTS.bodyMedium,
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
    fontFamily: FONTS.displayBold,
  },
  userName: {
    fontSize: 18,
    fontFamily: FONTS.displayBold,
    includeFontPadding: false,
  },
  userSub: {
    fontSize: 12,
    fontFamily: FONTS.bodyMedium,
    marginTop: 2,
  },
  scoreCol: {
    alignItems: 'flex-end',
    minWidth: 64,
    flexShrink: 0,
  },
  scoreVal: {
    width: '100%',
    textAlign: 'right',
    fontSize: 26,
    fontFamily: FONTS.displayBold,
    fontVariant: ['tabular-nums'],
  },
  scoreSub: {
    width: '100%',
    textAlign: 'right',
    fontSize: 11.5,
    fontFamily: FONTS.bodyRegular,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  statBox: {
    flex: 1,
    borderRadius: 20,
    paddingVertical: 14,
    paddingHorizontal: 13,
    alignItems: 'flex-start',
    borderWidth: 1,
  },
  statNum: {
    width: '100%',
    textAlign: 'left',
    fontSize: 21,
    fontFamily: FONTS.displayBold,
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    width: '100%',
    textAlign: 'left',
    fontSize: 11.5,
    fontFamily: FONTS.bodyRegular,
    marginTop: 3,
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
    fontSize: 16,
    fontFamily: FONTS.displayBold,
    includeFontPadding: false,
  },
  wrappedSub: {
    color: '#E0F2FE',
    fontSize: 11.5,
    fontFamily: FONTS.bodyRegular,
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
    fontSize: 17,
    fontFamily: FONTS.pageTitle,
    includeFontPadding: false,
    letterSpacing: -0.2,
    marginBottom: 10,
  },
  linkAction: {
    fontSize: 13,
    fontFamily: FONTS.bodySemiBold,
  },
  emptyRemText: {
    fontSize: 12,
    fontFamily: FONTS.bodyRegular,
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
    fontFamily: FONTS.bodySemiBold,
    fontVariant: ['tabular-nums'],
  },
  remLabel: {
    flex: 1,
    fontSize: 13.5,
    fontFamily: FONTS.bodyMedium,
  },
  remDelBtn: {
    padding: 4,
  },
  remTargetRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  remTargetPill: {
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
  },
  remTargetText: {
    fontSize: 10,
    fontFamily: FONTS.bodyMedium,
    includeFontPadding: false,
  },
  testNotifRow: {
    flexDirection: 'row',
    gap: 8,
  },
  soundSection: {
    borderTopWidth: 1.2,
    marginTop: 12,
    paddingTop: 12,
    gap: 9,
  },
  soundHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  soundLabel: {
    fontSize: 14,
    fontFamily: FONTS.bodyBold,
  },
  testNotifBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  testNotifText: {
    fontSize: 11.5,
    fontFamily: FONTS.bodyMedium,
    includeFontPadding: false,
  },
  soundChipsRow: {
    gap: 6,
    paddingVertical: 1,
  },
  soundChip: {
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 11,
    paddingVertical: 6.5,
  },
  soundChipLabel: {
    fontSize: 12,
    fontFamily: FONTS.bodyMedium,
    includeFontPadding: false,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 12,
  },
  settingLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingRight: 8,
  },
  infoLabel: {
    flexShrink: 1,
    fontSize: 14,
    fontFamily: FONTS.bodyBold,
    includeFontPadding: false,
  },
  infoValue: {
    flexShrink: 0,
    fontSize: 13.5,
    fontFamily: FONTS.bodyMedium,
    includeFontPadding: false,
    fontVariant: ['tabular-nums'],
  },
  resetBtn: {
    borderRadius: 18,
    paddingVertical: 13,
    paddingHorizontal: 16,
    alignItems: 'center',
    borderWidth: 1,
  },
  dangerActionsWrap: {
    gap: 10,
  },
  backupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 10,
  },
  backupSub: {
    fontSize: 11.5,
    fontFamily: FONTS.bodyRegular,
    marginTop: 2,
    lineHeight: 16,
  },
  backupToastPill: {
    borderRadius: 9,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  backupToastText: {
    fontSize: 11,
    fontFamily: FONTS.bodyBold,
  },
  backupBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  backupBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 11,
  },
  backupBtnText: {
    fontSize: 13,
    fontFamily: FONTS.bodySemiBold,
    includeFontPadding: false,
  },
  confirmNameBox: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
    gap: 3,
  },
  confirmNameHint: {
    fontSize: 12,
    fontFamily: FONTS.bodyMedium,
  },
  confirmNameTarget: {
    fontSize: 15,
    fontFamily: FONTS.displayBold,
  },
  resetBtnText: {
    width: '100%',
    textAlign: 'center',
    fontSize: 13.5,
    fontFamily: FONTS.bodyBold,
    includeFontPadding: false,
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
    fontSize: 17.5,
    fontFamily: FONTS.displayBold,
    includeFontPadding: false,
    letterSpacing: 0,
  },
  modalDesc: {
    fontSize: 12.5,
    fontFamily: FONTS.bodyRegular,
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
    width: '100%',
    textAlign: 'center',
    fontSize: 12,
    fontFamily: FONTS.bodyBold,
    includeFontPadding: false,
  },
  inputRow: {
    flexDirection: 'row',
    gap: 10,
  },
  inputLabel: {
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
    marginBottom: 14,
  },
  timeBox: {
    borderWidth: 1,
    borderRadius: 16,
    height: 45,
    paddingHorizontal: 12,
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  hiddenTimeInput: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    opacity: 0.01,
    fontSize: 16,
  },
  timeDigitsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1.5,
  },
  timeDigitChar: {
    fontSize: 17,
    fontFamily: FONTS.displayBold,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
    minWidth: 11,
    textAlign: 'center',
  },
  timeColon: {
    fontSize: 17,
    fontFamily: FONTS.displayBold,
    includeFontPadding: false,
    marginHorizontal: 2,
    marginTop: -1,
  },
  timeClearBtn: {
    position: 'absolute',
    right: 8,
    padding: 2,
  },
  submitBtn: {
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
  },
  submitText: {
    width: '100%',
    textAlign: 'center',
    color: '#FFFFFF',
    fontSize: 15,
    fontFamily: FONTS.bodyBold,
    includeFontPadding: false,
  },
  groupsSection: {
    paddingTop: 16,
    marginTop: 14,
    gap: 11,
  },
  groupsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  groupsCount: {
    fontSize: 11.5,
    fontFamily: FONTS.bodyRegular,
  },
  groupsHint: {
    fontSize: 11.5,
    fontFamily: FONTS.bodyRegular,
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
    fontFamily: FONTS.bodyMedium,
  },
  catChipTap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  catHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  catExpandBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 4.5,
  },
  catExpandText: {
    fontSize: 11.5,
    fontFamily: FONTS.bodyMedium,
    includeFontPadding: false,
  },
  catCollapsedWrap: {
    maxHeight: 74,
    overflow: 'hidden',
    position: 'relative',
  },
  catFadeOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 30,
  },
  iconPickerRow: {
    gap: 6,
    paddingVertical: 2,
  },
  iconPickBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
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
    fontFamily: FONTS.bodyBold,
    includeFontPadding: false,
  },
  guideRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 12,
    marginTop: 6,
  },
  guideCard: {
    borderRadius: 18,
    padding: 13,
    borderWidth: 1,
    gap: 6,
  },
  guideCardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  guideCardTitle: {
    fontSize: 13.5,
    fontFamily: FONTS.bodyBold,
  },
  guideBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
  },
  guideBadgeText: {
    fontSize: 11,
    fontFamily: FONTS.bodyBold,
  },
  guideCardBody: {
    fontSize: 12,
    lineHeight: 17.5,
  },
  legendList: {
    gap: 7,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  legendDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  currencyValueWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  currencyPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
  },
  currencyPillText: {
    fontSize: 12,
    fontFamily: FONTS.bodyMedium,
  },
  currencyList: {
    gap: 8,
    paddingBottom: 6,
  },
  currencyOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 16,
    borderWidth: 1,
  },
  currencySymbolBox: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  currencySymbolText: {
    fontFamily: FONTS.displayBold,
    textAlign: 'center',
  },
  currencyOptionCode: {
    fontSize: 14,
    fontFamily: FONTS.displayBold,
  },
  currencyOptionName: {
    fontSize: 12,
    fontFamily: FONTS.bodyMedium,
    marginTop: 1,
  },
  nameDisplayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  namePencilBtn: {
    width: 24,
    height: 24,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameEditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  nameEditInput: {
    flex: 1,
    borderWidth: 1.2,
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 5,
    fontSize: 14,
    fontFamily: FONTS.bodyBold,
  },
  nameEditBtn: {
    width: 26,
    height: 26,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  soundTargetToggle: {
    flexDirection: 'row',
    borderRadius: 10,
    borderWidth: 1,
    padding: 2,
    gap: 2,
  },
  soundTargetBtn: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  soundTargetBtnText: {
    fontSize: 11,
    fontFamily: FONTS.bodyMedium,
  },
  backupStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 5,
  },
  backupStatusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  backupStatusText: {
    fontSize: 11.5,
    fontFamily: FONTS.bodyRegular,
  },
  reportFooterWrap: {
    marginTop: 16,
    paddingTop: 14,
  },
  walletSummaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 11,
    paddingVertical: 10,
  },
  walletSummaryIcon: {
    width: 32,
    height: 32,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  walletSummarySub: {
    fontSize: 11,
    fontFamily: FONTS.bodyRegular,
    marginTop: 2,
  },
  searchWrap: {
    gap: 8,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    fontFamily: FONTS.bodyMedium,
    paddingVertical: 0,
  },
  searchResultsCard: {
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  searchEmptyText: {
    fontSize: 12.5,
    fontFamily: FONTS.bodyRegular,
    textAlign: 'center',
    paddingVertical: 14,
  },
  searchResultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
  },
  searchResultIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchResultTitle: {
    fontSize: 13.5,
    fontFamily: FONTS.bodyBold,
  },
  searchResultSub: {
    fontSize: 11,
    fontFamily: FONTS.bodyRegular,
    marginTop: 1,
  },
  searchBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  searchBadgeText: {
    fontSize: 10.5,
    fontFamily: FONTS.bodyMedium,
  },
});
