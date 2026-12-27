import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BackHandler,
  Dimensions,
  Keyboard,
  type LayoutChangeEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Portal, useRegisterActiveOverlay } from '@/components/PortalHost';
import { useKeyboardScroll } from '@/hooks/useKeyboardScroll';
import { useTheme } from '@/store/AppContext';

interface SoftSheetModalProps {
  visible: boolean;
  onClose: () => void;
  /** Wrap content in a keyboard-aware auto-scrolling ScrollView (default: true). */
  scrollable?: boolean;
  /** Defer heavy body mount until the open glide settles so frames 1–2 never drop. */
  deferHeavyContent?: boolean;
  children: React.ReactNode;
}

const SHEET_TRAVEL_Y = 180;
const OPEN_EASE = Easing.bezier(0.32, 0.72, 0, 1);
const CLOSE_EASE = Easing.bezier(0.4, 0, 1, 1);

/**
 * 120Hz Reanimated Root-Portal Floating Sheet Modal with Swipe-to-Dismiss & Warm Mount:
 * - Zero Android <Modal> Dialog overhead (renders inside root <PortalHost>)
 * - Runs 100% on the native UI thread via Reanimated SharedValues & worklets
 * - Supports interactive finger swipe-to-dismiss (Gesture.Pan) with rubber-band resistance
 * - Warm-mounted after first open -> 0ms re-mount delay on subsequent opens
 * - Exact keyboard avoidance (~4px above keyboard) + auto-scroll to focused inputs
 */
export function SoftSheetModal({
  visible,
  onClose,
  scrollable = true,
  deferHeavyContent = false,
  children,
}: SoftSheetModalProps) {
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();

  const [hasEverOpened, setHasEverOpened] = useState(visible);
  const [isShowing, setIsShowing] = useState(visible);
  const [contentReady, setContentReady] = useState(!deferHeavyContent);
  const [rootHeight, setRootHeight] = useState(0);
  const isWarmRef = useRef(false);

  const handleRootLayout = useCallback((e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    if (h > 0) setRootHeight(h);
  }, []);

  const {
    scrollViewRef,
    keyboardHeight,
    handleScroll,
    scheduleFocusScroll,
  } = useKeyboardScroll(16);

  if (visible && !hasEverOpened) {
    setHasEverOpened(true);
  }
  if (visible && !isShowing) {
    setIsShowing(true);
    if (deferHeavyContent && contentReady) {
      setContentReady(false);
    }
  }

  // Lock background PagerView horizontal swiping whenever this sheet is open
  useRegisterActiveOverlay(visible);

  // Reanimated UI-thread SharedValues
  const translateY = useSharedValue(SHEET_TRAVEL_Y);
  const backdropProgress = useSharedValue(0);

  const finishOpen = useCallback(() => {
    if (deferHeavyContent) {
      setContentReady(true);
    }
  }, [deferHeavyContent]);

  const finishClose = useCallback(() => {
    setIsShowing(false);
    if (deferHeavyContent) {
      setContentReady(false);
    }
  }, [deferHeavyContent]);

  const dismissAndClose = useCallback(() => {
    Keyboard.dismiss();
    onClose();
  }, [onClose]);

  // Interactive UI-thread swipe-to-dismiss gesture on the top drag handle
  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .onUpdate((e) => {
          'worklet';
          const nextY = e.translationY < 0 ? e.translationY * 0.14 : e.translationY;
          translateY.set(nextY);
          backdropProgress.set(
            interpolate(nextY, [0, 220], [1, 0], Extrapolation.CLAMP)
          );
        })
        .onEnd((e) => {
          'worklet';
          const shouldDismiss = e.translationY > 75 || e.velocityY > 650;
          if (shouldDismiss) {
            backdropProgress.set(withTiming(0, { duration: 120 }));
            translateY.set(
              withTiming(
                SHEET_TRAVEL_Y + 80,
                { duration: 140, easing: CLOSE_EASE },
                (finished) => {
                  if (finished) {
                    runOnJS(dismissAndClose)();
                  }
                }
              )
            );
          } else {
            backdropProgress.set(withTiming(1, { duration: 140 }));
            translateY.set(
              withSpring(0, {
                stiffness: 320,
                damping: 30,
                mass: 0.9,
              })
            );
          }
        }),
    [translateY, backdropProgress, dismissAndClose]
  );

  // Hardware Android back button closes the open sheet cleanly
  useEffect(() => {
    if (!visible || Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      dismissAndClose();
      return true;
    });
    return () => sub.remove();
  }, [visible, dismissAndClose]);

  useEffect(() => {
    let rafId: number | null = null;

    const startOpen = () => {
      backdropProgress.set(
        withTiming(1, {
          duration: 150,
          easing: Easing.out(Easing.quad),
        })
      );
      translateY.set(
        withTiming(
          0,
          { duration: 250, easing: OPEN_EASE },
          (finished) => {
            if (finished) {
              runOnJS(finishOpen)();
            }
          }
        )
      );
    };

    if (visible) {
      backdropProgress.set(0);
      translateY.set(SHEET_TRAVEL_Y);

      if (isWarmRef.current) {
        // Warm-mounted: start immediately on UI thread (0ms mount delay!)
        startOpen();
      } else {
        rafId = requestAnimationFrame(() => {
          isWarmRef.current = true;
          startOpen();
        });
      }
    } else if (isShowing) {
      // Always dismiss keyboard when a warm-mounted sheet closes so focused inputs don't keep keyboard open
      Keyboard.dismiss();
      backdropProgress.set(
        withTiming(0, {
          duration: 130,
          easing: Easing.in(Easing.quad),
        })
      );
      translateY.set(
        withTiming(
          SHEET_TRAVEL_Y + 40,
          { duration: 145, easing: CLOSE_EASE },
          (finished) => {
            if (finished) {
              runOnJS(finishClose)();
            }
          }
        )
      );
    }

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [visible, isShowing, backdropProgress, translateY, finishOpen, finishClose]);

  const backdropAnimStyle = useAnimatedStyle(() => ({
    opacity: backdropProgress.value,
  }));

  const sheetAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  if (!hasEverOpened) return null;

  const isDark = palette.mode === 'dark';
  const screenHeight = Dimensions.get('screen').height;
  const topSafe = Math.max(insets.top, 12);
  const bottomSafe = Math.max(insets.bottom, 12);

  // Detect whether Android adjustResize already shrank the main Activity window so we NEVER
  // double-count keyboardHeight (keeps modal sitting cleanly ~4px above the keyboard!).
  const measuredRoot = rootHeight > 0 ? rootHeight : windowHeight;
  const alreadyResizedByOS =
    keyboardHeight > 0 && measuredRoot < screenHeight - keyboardHeight * 0.45;

  const containerBottomPad =
    keyboardHeight > 0
      ? alreadyResizedByOS
        ? 4
        : keyboardHeight + 4
      : bottomSafe + 8;

  const availableHeight =
    keyboardHeight > 0
      ? alreadyResizedByOS
        ? measuredRoot
        : measuredRoot - keyboardHeight
      : measuredRoot;

  const sheetMaxHeight =
    keyboardHeight > 0
      ? Math.max(220, availableHeight - topSafe - 12)
      : Math.min(windowHeight * 0.85, windowHeight - topSafe - bottomSafe - 20);

  return (
    <Portal>
      <View
        style={[styles.root, !isShowing && styles.warmHidden]}
        onLayout={handleRootLayout}
        pointerEvents={visible ? 'auto' : 'none'}
      >
        {/* Stationary dim overlay — UI thread opacity */}
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: isDark
                ? 'rgba(4, 10, 24, 0.36)'
                : 'rgba(15, 23, 42, 0.18)',
            },
            backdropAnimStyle,
          ]}
        />

        <View
          style={[
            styles.container,
            {
              paddingTop: topSafe + 8,
              paddingBottom: containerBottomPad,
            },
          ]}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={dismissAndClose} />

          {/* Physical solid sheet: opacity stays 1, 120fps UI-thread transform */}
          <Animated.View
            renderToHardwareTextureAndroid
            style={[
              styles.sheet,
              {
                maxHeight: sheetMaxHeight,
                backgroundColor: palette.surfaceElevated,
                borderColor: palette.border,
                shadowColor: isDark ? '#000000' : '#111827',
              },
              sheetAnimStyle,
            ]}
          >
            {/* Generous top swipe-to-dismiss drag zone */}
            <GestureDetector gesture={panGesture}>
              <View style={styles.grabberZone}>
                <View
                  style={[
                    styles.grabber,
                    {
                      backgroundColor: isDark
                        ? 'rgba(148, 163, 184, 0.36)'
                        : 'rgba(148, 163, 184, 0.44)',
                    },
                  ]}
                />
              </View>
            </GestureDetector>

            {!contentReady ? (
              <View style={styles.skeletonWrap}>
                <View
                  style={[styles.skeletonBarLg, { backgroundColor: palette.surfaceSoft }]}
                />
                <View
                  style={[styles.skeletonBarSm, { backgroundColor: palette.surfaceTint }]}
                />
                <View
                  style={[styles.skeletonBox, { backgroundColor: palette.surfaceTint }]}
                />
              </View>
            ) : scrollable ? (
              <ScrollView
                ref={scrollViewRef}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                nestedScrollEnabled
                onScroll={handleScroll}
                scrollEventThrottle={32}
                onTouchEnd={scheduleFocusScroll}
                contentContainerStyle={styles.scrollContent}
              >
                {children}
              </ScrollView>
            ) : (
              children
            )}
          </Animated.View>
        </View>
      </View>
    </Portal>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  warmHidden: {
    opacity: 0,
    transform: [{ translateY: 9999 }],
  },
  container: {
    flex: 1,
    justifyContent: 'flex-end',
    paddingHorizontal: 12,
  },
  sheet: {
    borderRadius: 30,
    paddingHorizontal: 20,
    paddingBottom: 18,
    borderWidth: 1.2,
    ...Platform.select({
      ios: {
        shadowOffset: { width: 0, height: 14 },
        shadowOpacity: 0.24,
        shadowRadius: 28,
      },
      android: {
        elevation: 0,
      },
      default: {
        shadowOffset: { width: 0, height: 14 },
        shadowOpacity: 0.22,
        shadowRadius: 28,
      },
    }),
  },
  grabberZone: {
    paddingTop: 10,
    paddingBottom: 14,
    marginHorizontal: -20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grabber: {
    width: 40,
    height: 4.5,
    borderRadius: 99,
  },
  scrollContent: {
    paddingBottom: 4,
  },
  skeletonWrap: {
    gap: 12,
    paddingVertical: 10,
    minHeight: 280,
  },
  skeletonBarLg: {
    height: 20,
    width: '55%',
    borderRadius: 10,
  },
  skeletonBarSm: {
    height: 14,
    width: '80%',
    borderRadius: 8,
  },
  skeletonBox: {
    height: 120,
    width: '100%',
    borderRadius: 18,
  },
});
