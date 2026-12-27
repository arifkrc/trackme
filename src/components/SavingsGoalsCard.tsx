import React, { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';

import { AppText as Text } from '@/components/AppText';
import { SavingsJarIcon } from '@/components/SavingsJarIcon';
import { SoftEnterView } from '@/components/SoftEnterView';
import { SoftSheetModal } from '@/components/SoftSheetModal';
import type { getCardShadow, ThemePalette } from '@/theme/colors';
import { FONTS } from '@/theme/typography';
import type { SavingsGoalItem } from '@/types/app';
import {
  formatMoneyEditable,
  parseMoneyInput,
  sanitizeMoneyInput,
} from '@/utils/dates';

interface SavingsGoalsCardProps {
  goals: SavingsGoalItem[];
  currencySymbol: string;
  lastAddedId: string | null;
  palette: ThemePalette;
  cardShadow: ReturnType<typeof getCardShadow>;
  fmtMoney: (val: number) => string;
  /** When false (Cüzdan screen), hides completed goals so they live in Profile › Cüzdan. Default: false. */
  showCompleted?: boolean;
  /** Render flat without outer card container (for embedding inside Profile's Cüzdan card). */
  embedded?: boolean;
  onAdd: (params: { title: string; target: number; saved?: number }) => void;
  onDeposit: (
    goalId: string,
    delta: number,
    options?: { deductFromBalance?: boolean }
  ) => void;
  onUpdate: (params: { id: string; title: string; target: number; saved: number }) => void;
  onDelete: (goalId: string) => void;
}

const QUICK_AMOUNTS = [100, 250, 500, 1000];

export const SavingsGoalsCard = React.memo(function SavingsGoalsCard({
  goals,
  currencySymbol,
  lastAddedId,
  palette,
  cardShadow,
  fmtMoney,
  showCompleted = false,
  embedded = false,
  onAdd,
  onDeposit,
  onUpdate,
  onDelete,
}: SavingsGoalsCardProps) {
  // Add / Edit Goal Modal state
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingsGoalItem | null>(null);
  const [titleInput, setTitleInput] = useState('');
  const [targetInput, setTargetInput] = useState('');
  const [savedInput, setSavedInput] = useState('');

  // Quick Deposit / Withdraw Modal state
  const [depositGoalId, setDepositGoalId] = useState<string | null>(null);
  const [depositRaw, setDepositRaw] = useState('');
  const [depositMode, setDepositMode] = useState<'add' | 'withdraw'>('add');
  const [deductFromBalance, setDeductFromBalance] = useState(true);
  const [coinDropCounts, setCoinDropCounts] = useState<Record<string, number>>({});
  const [lastDepositRatios, setLastDepositRatios] = useState<Record<string, number>>({});
  const [expanded, setExpanded] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'done'>('all');
  const coinTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (coinTimerRef.current) clearTimeout(coinTimerRef.current);
    };
  }, []);

  const fadeColors = useMemo<readonly [string, string, string]>(
    () =>
      palette.mode === 'dark'
        ? ['rgba(24, 28, 36, 0.06)', 'rgba(24, 28, 36, 0.84)', '#181C24']
        : ['rgba(255, 255, 255, 0.06)', 'rgba(255, 255, 255, 0.86)', '#FFFFFF'],
    [palette.mode]
  );

  const depositGoal = useMemo(
    () => (depositGoalId ? goals.find((g) => g.id === depositGoalId) ?? null : null),
    [depositGoalId, goals]
  );

  const openCreateModal = useCallback(() => {
    setEditingGoal(null);
    setTitleInput('');
    setTargetInput('');
    setSavedInput('');
    setFormModalOpen(true);
  }, []);

  const openEditModal = useCallback((goal: SavingsGoalItem) => {
    setEditingGoal(goal);
    setTitleInput(goal.title);
    setTargetInput(formatMoneyEditable(goal.target));
    setSavedInput(formatMoneyEditable(goal.saved));
    setFormModalOpen(true);
  }, []);

  const handleSaveGoal = useCallback(() => {
    const cleanTitle = titleInput.trim();
    const target = parseMoneyInput(targetInput);
    const saved = parseMoneyInput(savedInput);
    if (!cleanTitle || !target || target <= 0) return;

    Keyboard.dismiss();
    setFormModalOpen(false);
    startTransition(() => {
      if (editingGoal) {
        onUpdate({ id: editingGoal.id, title: cleanTitle, target, saved });
      } else {
        onAdd({ title: cleanTitle, target, saved });
      }
    });
  }, [titleInput, targetInput, savedInput, editingGoal, onUpdate, onAdd]);

  const handleDeleteGoal = useCallback(() => {
    if (!editingGoal) return;
    const idToDelete = editingGoal.id;
    Keyboard.dismiss();
    setFormModalOpen(false);
    startTransition(() => {
      onDelete(idToDelete);
    });
  }, [editingGoal, onDelete]);

  const openDepositModal = useCallback((goal: SavingsGoalItem) => {
    setDepositGoalId(goal.id);
    setDepositRaw('');
    setDepositMode('add');
    setDeductFromBalance(true);
  }, []);

  const closeDepositModal = useCallback(() => {
    Keyboard.dismiss();
    setDepositGoalId(null);
  }, []);

  const handleConfirmDeposit = useCallback(
    (overrideAmount?: number) => {
      if (!depositGoal) return;
      const amt =
        overrideAmount ?? parseMoneyInput(depositRaw);
      if (!amt || amt <= 0) return;

      const targetGoalId = depositGoal.id;
      const depositRatio = depositGoal.target > 0 ? amt / depositGoal.target : 0.1;
      const isAdd = depositMode === 'add';
      const delta = isAdd ? amt : -amt;

      if (Platform.OS !== 'web') {
        Haptics.impactAsync(
          isAdd ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light
        ).catch(() => {});
      }

      Keyboard.dismiss();
      setDepositRaw('');
      setDepositGoalId(null);

      // Update balance smoothly via startTransition so modal close never drops a frame
      const shouldDeduct = deductFromBalance;
      startTransition(() => {
        onDeposit(targetGoalId, delta, { deductFromBalance: shouldDeduct });
      });

      // Trigger the 120Hz ratio-aware coin/banknote-drop + jar squish animation on the card
      if (isAdd) {
        if (coinTimerRef.current) clearTimeout(coinTimerRef.current);
        coinTimerRef.current = setTimeout(() => {
          setLastDepositRatios((prev) => ({ ...prev, [targetGoalId]: depositRatio }));
          setCoinDropCounts((prev) => ({
            ...prev,
            [targetGoalId]: (prev[targetGoalId] ?? 0) + 1,
          }));
        }, 145);
      }
      return;
    },
    [depositGoal, depositRaw, depositMode, deductFromBalance, onDeposit]
  );

  const { visibleGoals, activeCount, completedCount, totalSaved, totalTarget } = useMemo(() => {
    const active: SavingsGoalItem[] = [];
    const completed: SavingsGoalItem[] = [];
    for (const g of goals) {
      if (g.target > 0 && g.saved >= g.target) completed.push(g);
      else active.push(g);
    }
    let list: SavingsGoalItem[];
    if (!showCompleted) {
      list = active;
    } else if (statusFilter === 'active') {
      list = active;
    } else if (statusFilter === 'done') {
      list = completed;
    } else {
      list = [...active, ...completed];
    }
    return {
      visibleGoals: list,
      activeCount: active.length,
      completedCount: completed.length,
      totalSaved: goals.reduce((s, g) => s + g.saved, 0),
      totalTarget: goals.reduce((s, g) => s + g.target, 0),
    };
  }, [goals, showCompleted, statusFilter]);

  const isExpandable = visibleGoals.length > 2;
  const isCollapsed = isExpandable && !expanded;
  const displayedGoals = isCollapsed ? visibleGoals.slice(0, 2) : visibleGoals;
  const peekGoal = isCollapsed ? visibleGoals[2] : null;
  const jarSize = embedded ? 36 : 42;

  const renderGoalRow = (goal: SavingsGoalItem, isPeek = false) => {
    const rawRatio = goal.target > 0 ? goal.saved / goal.target : 0;
    const pct = Math.round(rawRatio * 100);
    const isComplete = pct >= 100;
    const isOverflowing = goal.saved > goal.target && goal.target > 0;
    const remaining = Math.max(0, goal.target - goal.saved);
    const extraSaved = Math.max(0, goal.saved - goal.target);

    return (
      <SoftEnterView
        key={isPeek ? `peek_${goal.id}` : goal.id}
        animate={!isPeek && goal.id === lastAddedId}
        style={[
          embedded ? styles.goalRowCompact : styles.goalRow,
          {
            backgroundColor: isComplete ? palette.emeraldBg : palette.surfaceTint,
            borderColor: isComplete ? palette.emeraldBorder : palette.borderSoft,
          },
        ]}
      >
        {embedded ? (
          <View
            style={[
              styles.embeddedPctBadge,
              {
                backgroundColor: isComplete ? palette.emeraldBg : palette.blueSoft,
                borderColor: isComplete ? palette.emeraldBorder : palette.borderSoft,
              },
            ]}
          >
            <Text
              style={[
                styles.embeddedPctText,
                { color: isComplete ? palette.emerald : palette.blue },
              ]}
            >
              %{pct}
            </Text>
          </View>
        ) : (
          <View style={styles.jarWrap}>
            <SavingsJarIcon
              progress={rawRatio}
              size={jarSize}
              fillColor={isComplete ? palette.emerald : palette.blue}
              fillColorLight={isComplete ? '#34D399' : palette.blueSky}
              strokeColor={isComplete ? palette.emerald : palette.blue}
              emptyBgColor={palette.surface}
              coinDropKey={isPeek ? 0 : coinDropCounts[goal.id] ?? 0}
              lastDepositRatio={lastDepositRatios[goal.id] ?? 0.05}
              currencySymbol={currencySymbol}
            />
            <View
              style={[
                styles.pctPill,
                {
                  backgroundColor: isComplete ? palette.emerald : palette.blue,
                },
              ]}
            >
              <Text style={styles.pctPillText}>%{pct}</Text>
            </View>
          </View>
        )}

        <Pressable
          disabled={isPeek}
          onPress={() => openEditModal(goal)}
          style={{ flex: 1 }}
        >
          <Text
            numberOfLines={1}
            style={[
              embedded ? styles.goalTitleCompact : styles.goalTitle,
              { color: palette.ink },
            ]}
          >
            {goal.title}
          </Text>
          <Text
            numberOfLines={1}
            style={[
              embedded ? styles.goalAmountsCompact : styles.goalAmounts,
              { color: isComplete ? palette.emerald : palette.blue },
            ]}
          >
            {fmtMoney(goal.saved)}{' '}
            <Text style={{ color: palette.muted, fontFamily: FONTS.bodyMedium }}>
              / {fmtMoney(goal.target)}
            </Text>
          </Text>
          {embedded ? (
            <View
              style={[
                styles.embeddedBarTrack,
                { backgroundColor: palette.surfaceSoft },
              ]}
            >
              <View
                style={[
                  styles.embeddedBarFill,
                  {
                    width: `${Math.min(100, Math.max(4, pct))}%`,
                    backgroundColor: isComplete ? palette.emerald : palette.blue,
                  },
                ]}
              />
            </View>
          ) : (
            <Text
              numberOfLines={1}
              style={[
                styles.goalRem,
                { color: isOverflowing ? palette.emerald : palette.mutedLight },
              ]}
            >
              {isOverflowing
                ? `Kumbara taşıyor (+${fmtMoney(extraSaved)})`
                : isComplete
                ? 'Hedefe ulaşıldı!'
                : `${fmtMoney(remaining)} kaldı`}
            </Text>
          )}
        </Pressable>

        <Pressable
          disabled={isPeek}
          onPress={() => openDepositModal(goal)}
          style={({ pressed }) => [
            embedded ? styles.depositBtnCompact : styles.depositBtn,
            {
              backgroundColor: isComplete ? palette.emerald : palette.blue,
            },
            pressed && styles.pressed,
          ]}
        >
          <Ionicons name="add" size={embedded ? 14 : 15} color="#FFFFFF" />
          {!embedded && <Text style={styles.depositBtnText}>At</Text>}
        </Pressable>
      </SoftEnterView>
    );
  };

  return (
    <>
      <View
        style={
          embedded
            ? undefined
            : [
                styles.card,
                cardShadow,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]
        }
      >
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={[embedded ? styles.titleCompact : styles.title, { color: palette.ink }]}>
              {showCompleted ? `Birikim Hedefleri (${goals.length})` : 'Birikim Kumbarası'}
            </Text>
            <Text style={[styles.sub, { color: palette.muted }]}>
              {goals.length > 0
                ? `${fmtMoney(totalSaved)} / ${fmtMoney(totalTarget)}${
                    completedCount > 0 ? ` · ${completedCount} tamam` : ''
                  }`
                : 'Hedef belirle, biriktirdikçe kumbaran dolsun'}
            </Text>
          </View>
          <View style={styles.headerRightActions}>
            {isExpandable && (
              <Pressable
                onPress={() => setExpanded((v) => !v)}
                hitSlop={6}
                style={({ pressed }) => [
                  styles.expandChip,
                  { backgroundColor: palette.surfaceSoft, borderColor: palette.borderSoft },
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.expandChipText, { color: palette.inkSecondary }]}>
                  {expanded ? 'Daralt' : `Tümü (${visibleGoals.length})`}
                </Text>
                <Ionicons
                  name={expanded ? 'chevron-up' : 'chevron-down'}
                  size={12}
                  color={palette.inkSecondary}
                />
              </Pressable>
            )}
            <Pressable onPress={openCreateModal} hitSlop={8}>
              <Text style={[styles.addLink, { color: palette.blue }]}>+ Hedef</Text>
            </Pressable>
          </View>
        </View>

        {showCompleted && expanded && goals.length > 2 && (
          <View style={styles.filterRow}>
            {(
              [
                { id: 'all', label: `Tümü (${goals.length})` },
                { id: 'active', label: `Aktif (${activeCount})` },
                { id: 'done', label: `Tamam (${completedCount})` },
              ] as const
            ).map((opt) => {
              const active = statusFilter === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => setStatusFilter(opt.id)}
                  style={[
                    styles.filterPill,
                    {
                      backgroundColor: active ? palette.blue : palette.surfaceSoft,
                      borderColor: active ? palette.blue : palette.borderSoft,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.filterPillText,
                      { color: active ? '#FFFFFF' : palette.inkSecondary },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}

        {visibleGoals.length === 0 ? (
          <Pressable
            onPress={openCreateModal}
            style={({ pressed }) => [
              styles.emptyBox,
              {
                backgroundColor: palette.surfaceTint,
                borderColor: palette.borderSoft,
              },
              pressed && styles.pressed,
            ]}
          >
            {!embedded && (
              <SavingsJarIcon
                progress={completedCount > 0 ? 1.15 : 0.35}
                size={38}
                fillColor={completedCount > 0 ? palette.emerald : palette.blue}
                fillColorLight={completedCount > 0 ? '#34D399' : palette.blueSky}
                strokeColor={completedCount > 0 ? palette.emerald : palette.blue}
                emptyBgColor={palette.surfaceSoft}
                currencySymbol={currencySymbol}
              />
            )}
            <View style={{ flex: 1 }}>
              <Text style={[styles.emptyTitle, { color: palette.ink }]}>
                {completedCount > 0
                  ? `${completedCount} hedefini tamamladın!`
                  : 'İlk birikim hedefini ekle'}
              </Text>
              <Text style={[styles.emptySub, { color: palette.muted }]}>
                {completedCount > 0
                  ? 'Tamamlanan hedefler Profil › Cüzdan altında. Yeni hedef ekle!'
                  : 'Tatil, telefon veya acil fon — her eklemede kumbara dolsun.'}
              </Text>
            </View>
            <Ionicons name="add-circle" size={20} color={palette.blue} />
          </Pressable>
        ) : (
          <View style={styles.list}>
            {displayedGoals.map((goal) => renderGoalRow(goal, false))}

            {peekGoal && (
              <Pressable
                onPress={() => setExpanded(true)}
                style={styles.peekWrap}
              >
                <View pointerEvents="none">{renderGoalRow(peekGoal, true)}</View>
                <LinearGradient
                  pointerEvents="none"
                  colors={fadeColors}
                  locations={[0, 0.55, 1]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 0, y: 1 }}
                  style={styles.peekFade}
                />
                <View
                  style={[
                    styles.peekPill,
                    { backgroundColor: palette.blueSoft, borderColor: palette.border },
                  ]}
                >
                  <Text style={[styles.peekPillText, { color: palette.blue }]}>
                    +{visibleGoals.length - 2} hedef daha göster
                  </Text>
                  <Ionicons name="chevron-down" size={12} color={palette.blue} />
                </View>
              </Pressable>
            )}

            {!showCompleted && completedCount > 0 && (
              <Text style={[styles.completedHint, { color: palette.muted }]}>
                {completedCount} tamamlanan birikim hedefi Profil › Cüzdan altında.
              </Text>
            )}
          </View>
        )}
      </View>

      {/* Add / Edit Savings Goal Modal */}
      <SoftSheetModal
        visible={formModalOpen}
        onClose={() => setFormModalOpen(false)}
      >
        <View style={styles.modalHeader}>
          <Text style={[styles.modalTitle, { color: palette.ink }]}>
            {editingGoal ? 'Birikim Hedefini Düzenle' : 'Yeni Birikim Hedefi'}
          </Text>
          <Pressable
            onPress={() => setFormModalOpen(false)}
            style={[styles.closeBtn, { backgroundColor: palette.surfaceSoft }]}
          >
            <Ionicons name="close" size={18} color={palette.muted} />
          </Pressable>
        </View>

        <Text style={[styles.label, { color: palette.inkSecondary }]}>Hedef Adı</Text>
        <TextInput
          value={titleInput}
          onChangeText={setTitleInput}
          placeholder="Örn: Tatil Fonu, Laptop, Acil Durum"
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
          <View style={{ flex: 1 }}>
            <Text style={[styles.label, { color: palette.inkSecondary }]}>
              Hedef Tutar ({currencySymbol})
            </Text>
            <TextInput
              value={targetInput}
              onChangeText={(t) => setTargetInput(sanitizeMoneyInput(t))}
              keyboardType="decimal-pad"
              placeholder="15000"
              placeholderTextColor={palette.mutedLight}
              style={[
                styles.input,
                {
                  backgroundColor: palette.surfaceTint,
                  borderColor: palette.border,
                  color: palette.blue,
                  fontFamily: FONTS.displayBold,
                },
              ]}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.label, { color: palette.inkSecondary }]}>
              Mevcut Birikim ({currencySymbol})
            </Text>
            <TextInput
              value={savedInput}
              onChangeText={(t) => setSavedInput(sanitizeMoneyInput(t))}
              keyboardType="decimal-pad"
              placeholder="0"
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

        {editingGoal ? (
          <View style={styles.actionRow}>
            <Pressable
              onPress={handleDeleteGoal}
              style={({ pressed }) => [
                styles.deleteBtn,
                {
                  backgroundColor: palette.roseSoft,
                  borderColor: palette.rose,
                },
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="trash-outline" size={16} color={palette.rose} />
              <Text style={[styles.deleteBtnText, { color: palette.rose }]}>Sil</Text>
            </Pressable>
            <Pressable
              onPress={handleSaveGoal}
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
            onPress={handleSaveGoal}
            style={({ pressed }) => [
              styles.submitBtn,
              { backgroundColor: palette.blue },
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.submitText}>Kumbarayı Oluştur</Text>
          </Pressable>
        )}
      </SoftSheetModal>

      {/* Quick Deposit / Withdraw Modal */}
      <SoftSheetModal
        visible={depositGoal !== null}
        onClose={closeDepositModal}
      >
        <View style={styles.modalHeader}>
          <Text style={[styles.modalTitle, { color: palette.ink }]}>
            {depositGoal?.title ?? 'Kumbara'}
          </Text>
          <Pressable
            onPress={closeDepositModal}
            style={[styles.closeBtn, { backgroundColor: palette.surfaceSoft }]}
          >
            <Ionicons name="close" size={18} color={palette.muted} />
          </Pressable>
        </View>

        <View style={styles.modeRow}>
          <Pressable
            onPress={() => setDepositMode('add')}
            style={[
              styles.modeBtn,
              {
                backgroundColor:
                  depositMode === 'add' ? palette.emerald : palette.surfaceSoft,
              },
            ]}
          >
            <Text
              style={[
                styles.modeBtnText,
                { color: depositMode === 'add' ? '#FFFFFF' : palette.inkSecondary },
              ]}
            >
              + Kumbaraya Ekle
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setDepositMode('withdraw')}
            style={[
              styles.modeBtn,
              {
                backgroundColor:
                  depositMode === 'withdraw' ? palette.rose : palette.surfaceSoft,
              },
            ]}
          >
            <Text
              style={[
                styles.modeBtnText,
                { color: depositMode === 'withdraw' ? '#FFFFFF' : palette.inkSecondary },
              ]}
            >
              - Çek
            </Text>
          </Pressable>
        </View>

        <View style={styles.quickChipsRow}>
          {QUICK_AMOUNTS.map((amt) => (
            <Pressable
              key={amt}
              onPress={() => handleConfirmDeposit(amt)}
              style={({ pressed }) => [
                styles.quickChip,
                {
                  backgroundColor: palette.surfaceTint,
                  borderColor: palette.border,
                },
                pressed && styles.pressed,
              ]}
            >
              <Text
                style={[
                  styles.quickChipText,
                  { color: depositMode === 'add' ? palette.emerald : palette.rose },
                ]}
              >
                {depositMode === 'add' ? '+' : '-'}
                {fmtMoney(amt)}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={[styles.label, { color: palette.inkSecondary }]}>
          Özel Tutar ({currencySymbol})
        </Text>
        <TextInput
          value={depositRaw}
          onChangeText={(t) => setDepositRaw(sanitizeMoneyInput(t))}
          keyboardType="decimal-pad"
          placeholder="Örn: 750"
          placeholderTextColor={palette.mutedLight}
          returnKeyType="done"
          onSubmitEditing={() => handleConfirmDeposit()}
          style={[
            styles.input,
            {
              backgroundColor: palette.surfaceTint,
              borderColor: palette.border,
              color: depositMode === 'add' ? palette.emerald : palette.rose,
              fontFamily: FONTS.displayBold,
              fontSize: 18,
            },
          ]}
        />

        <View
          style={[
            styles.deductRow,
            {
              backgroundColor: palette.surfaceTint,
              borderColor: palette.borderSoft,
            },
          ]}
        >
          <View style={{ flex: 1 }}>
            <Text style={[styles.deductTitle, { color: palette.ink }]}>
              {depositMode === 'add'
                ? 'Bu ayın bakiyesinden düş'
                : 'Bu ayın bakiyesine geri ekle'}
            </Text>
            <Text style={[styles.deductSub, { color: palette.muted }]}>
              {depositMode === 'add'
                ? deductFromBalance
                  ? 'Harcanabilir kalan bakiyenden kumbaraya ayrılır.'
                  : 'Harici veya eski birikim olarak ayrı kaydedilir.'
                : deductFromBalance
                ? 'Çekilen tutar bu ayın harcanabilir bakiyesine eklenir.'
                : 'Sadece kumbaradan düşer, aylık bakiyeyi değiştirmez.'}
            </Text>
          </View>
          <Switch
            value={deductFromBalance}
            onValueChange={setDeductFromBalance}
            trackColor={{ false: palette.border, true: palette.blue }}
            thumbColor="#FFFFFF"
          />
        </View>

        <Pressable
          onPress={() => handleConfirmDeposit()}
          style={({ pressed }) => [
            styles.submitBtn,
            {
              backgroundColor:
                depositMode === 'add' ? palette.emerald : palette.rose,
            },
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.submitText}>
            {depositMode === 'add' ? 'Kumbaraya At' : 'Kumbaradan Çek'}
          </Text>
        </Pressable>
      </SoftSheetModal>
    </>
  );
});

const styles = StyleSheet.create({
  card: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 15,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  title: {
    fontSize: 15.5,
    fontFamily: FONTS.displayBold,
  },
  sub: {
    fontSize: 11.5,
    fontFamily: FONTS.bodyMedium,
    marginTop: 1,
    fontVariant: ['tabular-nums'],
  },
  addLink: {
    fontSize: 13,
    fontFamily: FONTS.bodyBold,
  },
  emptyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 16,
    padding: 12,
  },
  emptyTitle: {
    fontSize: 13.5,
    fontFamily: FONTS.bodyBold,
  },
  emptySub: {
    fontSize: 11.5,
    fontFamily: FONTS.bodyRegular,
    marginTop: 2,
    lineHeight: 16,
  },
  list: {
    gap: 9,
  },
  goalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 11,
    paddingVertical: 10,
  },
  jarWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  pctPill: {
    position: 'absolute',
    bottom: -2,
    borderRadius: 8,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
  },
  pctPillText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontFamily: FONTS.bodyBold,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  goalTitle: {
    fontSize: 14,
    fontFamily: FONTS.bodyBold,
  },
  goalAmounts: {
    fontSize: 13,
    fontFamily: FONTS.bodyBold,
    fontVariant: ['tabular-nums'],
    marginTop: 1.5,
  },
  goalRem: {
    fontSize: 11,
    fontFamily: FONTS.bodyMedium,
    marginTop: 1.5,
  },
  depositBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  depositBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontFamily: FONTS.bodyBold,
    includeFontPadding: false,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 17,
    fontFamily: FONTS.displayBold,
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
  input: {
    borderWidth: 1,
    borderRadius: 15,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 14,
    marginBottom: 12,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  deleteBtnText: {
    fontSize: 14,
    fontFamily: FONTS.bodyBold,
  },
  submitBtn: {
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
  },
  submitText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontFamily: FONTS.bodyBold,
  },
  modeRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  modeBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 13,
    alignItems: 'center',
  },
  modeBtnText: {
    fontSize: 12.5,
    fontFamily: FONTS.bodyBold,
  },
  quickChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginBottom: 12,
  },
  quickChip: {
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  quickChipText: {
    fontSize: 12,
    fontFamily: FONTS.bodyBold,
    fontVariant: ['tabular-nums'],
  },
  pressed: {
    opacity: 0.85,
  },
  completedHint: {
    fontSize: 11.5,
    fontFamily: FONTS.bodyMedium,
    textAlign: 'center',
    marginTop: 2,
  },
  titleCompact: {
    fontSize: 14,
    fontFamily: FONTS.bodyBold,
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  expandChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 99,
    borderWidth: 1,
  },
  expandChipText: {
    fontSize: 11,
    fontFamily: FONTS.bodyMedium,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 8,
  },
  filterPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 99,
    borderWidth: 1,
  },
  filterPillText: {
    fontSize: 11,
    fontFamily: FONTS.bodyMedium,
  },
  goalRowCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  goalTitleCompact: {
    fontSize: 13,
    fontFamily: FONTS.bodyMedium,
  },
  goalAmountsCompact: {
    fontSize: 11.5,
    fontFamily: FONTS.bodyMedium,
    fontVariant: ['tabular-nums'],
    marginTop: 1,
  },
  depositBtnCompact: {
    width: 28,
    height: 28,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  peekWrap: {
    position: 'relative',
    maxHeight: 54,
    overflow: 'hidden',
    borderRadius: 14,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  peekFade: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
  },
  peekPill: {
    position: 'absolute',
    bottom: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
    borderWidth: 1,
  },
  peekPillText: {
    fontSize: 11,
    fontFamily: FONTS.bodyBold,
  },
  deductRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 15,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 14,
  },
  deductTitle: {
    fontSize: 13,
    fontFamily: FONTS.bodyBold,
  },
  deductSub: {
    fontSize: 11,
    fontFamily: FONTS.bodyRegular,
    marginTop: 2,
    lineHeight: 15,
  },
  embeddedPctBadge: {
    minWidth: 42,
    paddingHorizontal: 7,
    paddingVertical: 5,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  embeddedPctText: {
    fontSize: 11.5,
    fontFamily: FONTS.bodySemiBold,
    fontVariant: ['tabular-nums'],
  },
  embeddedBarTrack: {
    height: 4,
    borderRadius: 99,
    overflow: 'hidden',
    marginTop: 4,
  },
  embeddedBarFill: {
    height: '100%',
    borderRadius: 99,
  },
});
