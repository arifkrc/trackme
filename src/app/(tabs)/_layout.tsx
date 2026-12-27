import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import PagerView, {
  type PagerViewOnPageScrollEventData,
  type PagerViewOnPageSelectedEvent,
  type PagerViewProps,
} from 'react-native-pager-view';
import Reanimated, {
  Easing as ReanimatedEasing,
  runOnJS,
  useAnimatedStyle,
  useEvent,
  useHandler,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { AppText as Text } from '@/components/AppText';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AddExpenseModal } from '@/components/AddExpenseModal';
import { AddGoalModal } from '@/components/AddGoalModal';
import { AddHabitModal } from '@/components/AddHabitModal';
import { AddRecurringModal } from '@/components/AddRecurringModal';
import { LiquidGlassDock } from '@/components/LiquidGlassDock';
import { useHasActiveOverlay } from '@/components/PortalHost';
import { useAppActions, useModalStore, useTheme } from '@/store/AppContext';
import { FONTS } from '@/theme/typography';
import { getTodayDate } from '@/utils/dates';

import CalendarScreen from './calendar';
import FinanceScreen from './finance';
import ZincirScreen from './index';
import ProfileScreen from './profile';

const AnimatedPagerView = Reanimated.createAnimatedComponent(PagerView);

// Module-level imperative bridge so RNGH vertical-lock worklets can toggle PagerView
// scrolling with 0 React re-renders and without touching refs during render.
let imperativePagerInstance: PagerView | null = null;
function setImperativePagerScrollEnabled(enabled: boolean) {
  imperativePagerInstance?.setScrollEnabled(enabled);
}

// Memoized screen pages so changing activeIndex never re-renders any tab screen
const MemoZincirPage = React.memo(ZincirScreen);
const MemoFinancePage = React.memo(FinanceScreen);
const MemoCalendarPage = React.memo(CalendarScreen);
const MemoProfilePage = React.memo(ProfileScreen);

type PageScrollHandlerMap = {
  onPageScroll: (e: PagerViewOnPageScrollEventData) => void;
};

function usePagerScrollHandler(
  handlers: PageScrollHandlerMap,
  dependencies?: unknown[]
): PagerViewProps['onPageScroll'] {
  const { doDependenciesDiffer } = useHandler(handlers, dependencies);
  const subscribeForEvents = ['onPageScroll'];

  return useEvent<PagerViewOnPageScrollEventData>(
    (event) => {
      'worklet';
      const { onPageScroll } = handlers;
      if (onPageScroll && event.eventName.endsWith('PageScroll')) {
        onPageScroll(event);
      }
    },
    subscribeForEvents,
    doDependenciesDiffer
  ) as unknown as PagerViewProps['onPageScroll'];
}

/**
 * Isolated overlay subscribing ONLY to ModalContext, ThemeContext, and stable AppActions.
 * Opening menus/modals or mutating habits/finance NEVER re-renders <Tabs> or inactive screens!
 */
function GlobalModalsOverlay() {
  const insets = useSafeAreaInsets();
  const { palette } = useTheme();
  const {
    addHabit,
    updateHabit,
    deleteHabit,
    addGoal,
    addExpense,
    updateExpense,
    deleteExpense,
    addRecurringPayment,
    updateRecurringPayment,
    deleteRecurringPayment,
  } = useAppActions();
  const {
    activeModal,
    setActiveModal,
    editingHabitId,
    editingExpenseId,
    editingRecurringId,
    prefillParentTitle,
  } = useModalStore();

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

  const menuOpacity = useSharedValue(0);
  const menuScale = useSharedValue(0.95);
  const menuY = useSharedValue(18);

  const finishCloseMenu = useCallback(() => {
    setKeepMenuMounted(false);
  }, []);

  useEffect(() => {
    if (isQuickMenuOpen) {
      menuOpacity.set(0);
      menuScale.set(0.95);
      menuY.set(18);

      menuOpacity.set(
        withTiming(1, {
          duration: 185,
          easing: ReanimatedEasing.out(ReanimatedEasing.cubic),
        })
      );
      menuScale.set(
        withTiming(1, {
          duration: 220,
          easing: ReanimatedEasing.bezier(0.22, 1, 0.36, 1),
        })
      );
      menuY.set(
        withTiming(0, {
          duration: 220,
          easing: ReanimatedEasing.bezier(0.22, 1, 0.36, 1),
        })
      );
    } else if (keepMenuMounted) {
      menuOpacity.set(
        withTiming(
          0,
          {
            duration: 140,
            easing: ReanimatedEasing.in(ReanimatedEasing.quad),
          },
          (finished) => {
            'worklet';
            if (finished) runOnJS(finishCloseMenu)();
          }
        )
      );
      menuScale.set(
        withTiming(0.96, {
          duration: 145,
          easing: ReanimatedEasing.in(ReanimatedEasing.quad),
        })
      );
      menuY.set(
        withTiming(14, {
          duration: 145,
          easing: ReanimatedEasing.in(ReanimatedEasing.quad),
        })
      );
    }
  }, [isQuickMenuOpen, keepMenuMounted, menuOpacity, menuScale, menuY, finishCloseMenu]);

  const menuBackdropAnimStyle = useAnimatedStyle(() => ({
    opacity: menuOpacity.value,
  }));

  const menuCardAnimStyle = useAnimatedStyle(() => ({
    opacity: menuOpacity.value,
    transform: [{ translateY: menuY.value }, { scale: menuScale.value }],
  }));

  const closeModal = useCallback(() => setActiveModal('none'), [setActiveModal]);
  const openModalWithHaptic = useCallback(
    (kind: 'habit' | 'goal' | 'expense' | 'recurring') => {
      if (Platform.OS !== 'web') {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      }
      setActiveModal(kind);
    },
    [setActiveModal]
  );
  const todayDay = useMemo(() => getTodayDate().getDate(), []);
  const isDark = palette.mode === 'dark';

  return (
    <>
      {(keepMenuMounted || isQuickMenuOpen) && (
        <View style={styles.popoverOverlay} pointerEvents="box-none">
          <Reanimated.View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundColor: isDark
                  ? 'rgba(4, 10, 24, 0.24)'
                  : 'rgba(15, 23, 42, 0.10)',
              },
              menuBackdropAnimStyle,
            ]}
          />
          <Pressable style={StyleSheet.absoluteFill} onPress={closeModal} />
          <Reanimated.View
            style={[
              styles.menuCard,
              {
                backgroundColor: palette.surfaceElevated,
                borderColor: isDark
                  ? 'rgba(148, 197, 255, 0.24)'
                  : 'rgba(219, 234, 254, 0.96)',
                shadowColor: isDark ? '#000000' : '#0D3482',
                bottom: Math.max(insets.bottom, 12) + 88,
              },
              menuCardAnimStyle,
            ]}
          >
            {(lastQuickMenuKind === 'quickMenuHabits' ||
              lastQuickMenuKind === 'quickMenuAll') && (
              <>
                <Pressable
                  onPress={() => openModalWithHaptic('habit')}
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
                  onPress={() => openModalWithHaptic('goal')}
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
                  onPress={() => openModalWithHaptic('expense')}
                  style={({ pressed }) => [styles.menuItem, pressed && styles.pressed]}
                >
                  <View style={[styles.menuIconBox, { backgroundColor: palette.blueSoft }]}>
                    <Ionicons name="wallet-outline" size={16} color={palette.blue} />
                  </View>
                  <Text style={[styles.menuLabel, { color: palette.ink }]}>Harcama Ekle</Text>
                </Pressable>

                <View style={[styles.divider, { backgroundColor: palette.borderSoft }]} />

                <Pressable
                  onPress={() => openModalWithHaptic('recurring')}
                  style={({ pressed }) => [styles.menuItem, pressed && styles.pressed]}
                >
                  <View style={[styles.menuIconBox, { backgroundColor: palette.blueSoft }]}>
                    <Ionicons name="calendar-outline" size={16} color={palette.blue} />
                  </View>
                  <Text style={[styles.menuLabel, { color: palette.ink }]}>Düzenli Ödeme</Text>
                </Pressable>
              </>
            )}
          </Reanimated.View>
        </View>
      )}

      <AddHabitModal
        visible={activeModal === 'habit'}
        editingId={editingHabitId}
        onClose={closeModal}
        onSubmit={addHabit}
        onUpdate={updateHabit}
        onDelete={deleteHabit}
      />
      <AddGoalModal
        visible={activeModal === 'goal'}
        defaultPeriod="weekly"
        onClose={closeModal}
        onSubmit={addGoal}
      />
      <AddExpenseModal
        visible={activeModal === 'expense'}
        editingId={editingExpenseId}
        onClose={closeModal}
        onSubmit={addExpense}
        onUpdate={updateExpense}
        onDelete={deleteExpense}
      />
      <AddRecurringModal
        visible={activeModal === 'recurring'}
        defaultDay={todayDay}
        editingId={editingRecurringId}
        prefillParentTitle={prefillParentTitle}
        onClose={closeModal}
        onSubmit={addRecurringPayment}
        onUpdate={updateRecurringPayment}
        onDelete={deleteRecurringPayment}
      />
    </>
  );
}

export default function TabLayout() {
  const { palette } = useTheme();
  const { activeModal, setActiveModal } = useModalStore();
  const hasActiveOverlay = useHasActiveOverlay();
  const isAnyModalOpen = activeModal !== 'none' || hasActiveOverlay;
  const pagerRef = useRef<PagerView>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const activeIndexRef = useRef(0);
  const scrollProgress = useSharedValue(0);

  // 1:1 UI-thread native PagerView scroll tracking -> drives LiquidGlassDock droplet at 120Hz
  const handlePageScroll = usePagerScrollHandler(
    {
      onPageScroll: (e) => {
        'worklet';
        scrollProgress.set(e.position + e.offset);
      },
    },
    [scrollProgress]
  );

  const handlePageSelected = useCallback(
    (e: PagerViewOnPageSelectedEvent) => {
      const nextIdx = e.nativeEvent.position;
      scrollProgress.set(nextIdx);
      if (nextIdx !== activeIndexRef.current) {
        activeIndexRef.current = nextIdx;
        setActiveIndex(nextIdx);
        setActiveModal('none');
      }
    },
    [scrollProgress, setActiveModal]
  );

  const handleSelectTab = useCallback(
    (index: number) => {
      activeIndexRef.current = index;
      setActiveIndex(index);
      if (Platform.OS === 'web') {
        scrollProgress.set(
          withTiming(index, {
            duration: 240,
            easing: ReanimatedEasing.bezier(0.22, 1, 0.36, 1),
          })
        );
      } else {
        pagerRef.current?.setPage(index);
      }
    },
    [scrollProgress]
  );

  // Directional Lock (Yön Kilidi) + Touch Slop (Eşik Ayarı) for Gesture Conflict prevention:
  // Locks PagerView horizontal swiping imperatively (0 re-renders) the instant vertical scroll
  // exceeds 10px before horizontal movement hits 24px, so diagonal thumb scrolling never flips tabs!
  const attachPagerRef = useCallback((node: PagerView | null) => {
    pagerRef.current = node;
    imperativePagerInstance = node;
  }, []);

  const lockPagerForVertical = useCallback(() => {
    if (!isAnyModalOpen) {
      setImperativePagerScrollEnabled(false);
    }
  }, [isAnyModalOpen]);

  const unlockPagerAfterVertical = useCallback(() => {
    setImperativePagerScrollEnabled(!isAnyModalOpen);
  }, [isAnyModalOpen]);

  const verticalDirectionalLockGesture = useMemo(() => {
    const verticalLock = Gesture.Pan()
      .activeOffsetY([-10, 10])
      .failOffsetX([-24, 24])
      .onStart(() => {
        'worklet';
        runOnJS(lockPagerForVertical)();
      })
      .onFinalize(() => {
        'worklet';
        runOnJS(unlockPagerAfterVertical)();
      });

    return Gesture.Simultaneous(verticalLock, Gesture.Native());
  }, [lockPagerForVertical, unlockPagerAfterVertical]);

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
      {Platform.OS === 'web' ? (
        <View style={styles.page}>
          {activeIndex === 0 && <MemoZincirPage />}
          {activeIndex === 1 && <MemoFinancePage />}
          {activeIndex === 2 && <MemoCalendarPage />}
          {activeIndex === 3 && <MemoProfilePage />}
        </View>
      ) : (
        <GestureDetector gesture={verticalDirectionalLockGesture}>
          <AnimatedPagerView
            ref={attachPagerRef}
            style={[styles.pager, { backgroundColor: palette.bg }]}
            initialPage={0}
            offscreenPageLimit={3}
            scrollEnabled={!isAnyModalOpen}
            keyboardDismissMode="on-drag"
            onPageScroll={handlePageScroll}
            onPageSelected={handlePageSelected}
          >
            <View key="index" style={styles.page} collapsable={false}>
              <MemoZincirPage />
            </View>
            <View key="finance" style={styles.page} collapsable={false}>
              <MemoFinancePage />
            </View>
            <View key="calendar" style={styles.page} collapsable={false}>
              <MemoCalendarPage />
            </View>
            <View key="profile" style={styles.page} collapsable={false}>
              <MemoProfilePage />
            </View>
          </AnimatedPagerView>
        </GestureDetector>
      )}

      <LiquidGlassDock
        activeIndex={activeIndex}
        scrollProgress={scrollProgress}
        onSelectTab={handleSelectTab}
      />
      <GlobalModalsOverlay />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  pager: {
    flex: 1,
  },
  page: {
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
    fontFamily: FONTS.bodyBold,
  },
  divider: {
    height: 1,
    marginHorizontal: 8,
  },
  pressed: {
    opacity: 0.82,
    transform: [{ scale: 0.96 }],
  },
});
