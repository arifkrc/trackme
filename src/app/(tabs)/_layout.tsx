import React, { useEffect, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AddExpenseModal } from '@/components/AddExpenseModal';
import { AddGoalModal } from '@/components/AddGoalModal';
import { AddHabitModal } from '@/components/AddHabitModal';
import { AddRecurringModal } from '@/components/AddRecurringModal';
import { LiquidGlassDock } from '@/components/LiquidGlassDock';
import { useAppStore, useModalStore } from '@/store/AppContext';
import { getTodayDate } from '@/utils/dates';

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const {
    palette,
    addHabit,
    addGoal,
    addExpense,
    addRecurringPayment,
    updateRecurringPayment,
    deleteRecurringPayment,
  } = useAppStore();
  const { activeModal, setActiveModal, editingRecurringId, prefillParentTitle } =
    useModalStore();

  const isQuickMenuOpen =
    activeModal === 'quickMenuHabits' ||
    activeModal === 'quickMenuFinance' ||
    activeModal === 'quickMenuAll';
  const [keepMenuMounted, setKeepMenuMounted] = useState(false);
  const [lastQuickMenuKind, setLastQuickMenuKind] = useState<
    'quickMenuHabits' | 'quickMenuFinance' | 'quickMenuAll'
  >('quickMenuHabits');

  if (isQuickMenuOpen && !keepMenuMounted) {
    setKeepMenuMounted(true);
  }
  if (isQuickMenuOpen && activeModal !== lastQuickMenuKind) {
    setLastQuickMenuKind(activeModal);
  }

  const [menuOpacity] = useState(() => new Animated.Value(0));
  const [menuScale] = useState(() => new Animated.Value(0.95));
  const [menuY] = useState(() => new Animated.Value(20));

  useEffect(() => {
    if (isQuickMenuOpen) {
      menuOpacity.setValue(0);
      menuScale.setValue(0.95);
      menuY.setValue(20);

      Animated.parallel([
        Animated.timing(menuOpacity, {
          toValue: 1,
          duration: 200,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(menuScale, {
          toValue: 1,
          duration: 240,
          easing: Easing.bezier(0.22, 1, 0.36, 1),
          useNativeDriver: true,
        }),
        Animated.timing(menuY, {
          toValue: 0,
          duration: 240,
          easing: Easing.bezier(0.22, 1, 0.36, 1),
          useNativeDriver: true,
        }),
      ]).start();
    } else if (keepMenuMounted) {
      Animated.parallel([
        Animated.timing(menuOpacity, {
          toValue: 0,
          duration: 155,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(menuScale, {
          toValue: 0.96,
          duration: 165,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(menuY, {
          toValue: 14,
          duration: 165,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (finished) setKeepMenuMounted(false);
      });
    }
  }, [isQuickMenuOpen, keepMenuMounted, menuOpacity, menuScale, menuY]);

  const todayDay = getTodayDate().getDate();
  const isDark = palette.mode === 'dark';

  return (
    <View style={styles.root}>
      <Tabs
        screenOptions={{
          headerShown: false,
        }}
        tabBar={(props) => <LiquidGlassDock {...props} />}
      >
        <Tabs.Screen name="index" options={{ title: 'Zincir' }} />
        <Tabs.Screen name="finance" options={{ title: 'Harcama' }} />
        <Tabs.Screen name="calendar" options={{ title: 'Takvim' }} />
        <Tabs.Screen name="profile" options={{ title: 'Profil' }} />
      </Tabs>

      {/* Instant Quick-Add Popover with gentle stationary dim backdrop */}
      {(keepMenuMounted || isQuickMenuOpen) && (
        <View style={styles.popoverOverlay} pointerEvents="box-none">
          <Animated.View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundColor: isDark
                  ? 'rgba(4, 10, 24, 0.24)'
                  : 'rgba(15, 23, 42, 0.10)',
                opacity: menuOpacity,
              },
            ]}
          />
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setActiveModal('none')}
          />
          <Animated.View
            style={[
              styles.menuCard,
              {
                backgroundColor: palette.surfaceElevated,
                borderColor: isDark
                  ? 'rgba(148, 197, 255, 0.24)'
                  : 'rgba(219, 234, 254, 0.96)',
                shadowColor: isDark ? '#000000' : '#0D3482',
                bottom: Math.max(insets.bottom, 12) + 88,
                opacity: menuOpacity,
                transform: [{ translateY: menuY }, { scale: menuScale }],
              },
            ]}
          >
            {(lastQuickMenuKind === 'quickMenuHabits' ||
              lastQuickMenuKind === 'quickMenuAll') && (
              <>
                <Pressable
                  onPress={() => setActiveModal('habit')}
                  style={({ pressed }) => [styles.menuItem, pressed && styles.pressed]}
                >
                  <View style={[styles.menuIconBox, { backgroundColor: palette.blueSoft }]}>
                    <Ionicons name="link" size={16} color={palette.blue} />
                  </View>
                  <Text style={[styles.menuLabel, { color: palette.ink }]}>
                    Alışkanlık / Rutin
                  </Text>
                </Pressable>

                <View style={[styles.divider, { backgroundColor: palette.borderSoft }]} />

                <Pressable
                  onPress={() => setActiveModal('goal')}
                  style={({ pressed }) => [styles.menuItem, pressed && styles.pressed]}
                >
                  <View style={[styles.menuIconBox, { backgroundColor: palette.blueSoft }]}>
                    <Ionicons name="flag-outline" size={16} color={palette.blue} />
                  </View>
                  <Text style={[styles.menuLabel, { color: palette.ink }]}>Hedef Ekle</Text>
                </Pressable>
              </>
            )}

            {lastQuickMenuKind === 'quickMenuAll' && (
              <View style={[styles.divider, { backgroundColor: palette.borderSoft }]} />
            )}

            {(lastQuickMenuKind === 'quickMenuFinance' ||
              lastQuickMenuKind === 'quickMenuAll') && (
              <>
                <Pressable
                  onPress={() => setActiveModal('expense')}
                  style={({ pressed }) => [styles.menuItem, pressed && styles.pressed]}
                >
                  <View style={[styles.menuIconBox, { backgroundColor: palette.blueSoft }]}>
                    <Ionicons name="wallet-outline" size={16} color={palette.blue} />
                  </View>
                  <Text style={[styles.menuLabel, { color: palette.ink }]}>Harcama Ekle</Text>
                </Pressable>

                <View style={[styles.divider, { backgroundColor: palette.borderSoft }]} />

                <Pressable
                  onPress={() => setActiveModal('recurring')}
                  style={({ pressed }) => [styles.menuItem, pressed && styles.pressed]}
                >
                  <View style={[styles.menuIconBox, { backgroundColor: palette.blueSoft }]}>
                    <Ionicons name="calendar-outline" size={16} color={palette.blue} />
                  </View>
                  <Text style={[styles.menuLabel, { color: palette.ink }]}>Düzenli Ödeme</Text>
                </Pressable>
              </>
            )}
          </Animated.View>
        </View>
      )}

      {/* Global SoftSheet Modals */}
      <AddHabitModal
        visible={activeModal === 'habit'}
        onClose={() => setActiveModal('none')}
        onSubmit={addHabit}
      />
      <AddGoalModal
        visible={activeModal === 'goal'}
        defaultPeriod="weekly"
        onClose={() => setActiveModal('none')}
        onSubmit={addGoal}
      />
      <AddExpenseModal
        visible={activeModal === 'expense'}
        onClose={() => setActiveModal('none')}
        onSubmit={addExpense}
      />
      <AddRecurringModal
        visible={activeModal === 'recurring'}
        defaultDay={todayDay}
        editingId={editingRecurringId}
        prefillParentTitle={prefillParentTitle}
        onClose={() => setActiveModal('none')}
        onSubmit={addRecurringPayment}
        onUpdate={updateRecurringPayment}
        onDelete={deleteRecurringPayment}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  popoverOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 42,
    alignItems: 'center',
  },
  menuCard: {
    position: 'absolute',
    borderRadius: 24,
    paddingVertical: 6,
    paddingHorizontal: 6,
    borderWidth: 1.2,
    minWidth: 214,
    ...Platform.select({
      ios: {
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: 0.24,
        shadowRadius: 24,
      },
      android: {
        elevation: 14,
      },
      default: {
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: 0.22,
        shadowRadius: 24,
      },
    }),
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 14,
  },
  menuIconBox: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuLabel: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  divider: {
    height: 1,
    marginHorizontal: 8,
  },
  pressed: {
    opacity: 0.78,
  },
});
