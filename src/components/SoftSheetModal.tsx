import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  Dimensions,
  Easing,
  type LayoutChangeEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Portal } from '@/components/PortalHost';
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

// Official Apple iOS sheet velvety deceleration curve + crisp accelerating exit curve
const IOS_SHEET_OPEN_EASE = Easing.bezier(0.32, 0.72, 0, 1);
const IOS_SHEET_CLOSE_EASE = Easing.bezier(0.4, 0, 1, 1);
const SHEET_TRAVEL_Y = 160;

/**
 * Root-Portal Floating Sheet Modal with Apple iOS sheet physics & Warm Mount:
 * - Zero Android <Modal> Dialog latency (renders in root <PortalHost>)
 * - Sheet itself stays opacity: 1 (zero offscreen alpha-blending overhead on Android!);
 *   only the dim backdrop fades smoothly (140ms) while the physical surface glides up
 *   with Apple's Easing.bezier(0.32, 0.72, 0, 1) (300ms).
 * - Warm-mounted after first open -> 0ms re-mount delay on subsequent opens!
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

  // Warm mount: once opened for the first time, keep shell mounted offscreen so 2nd+ opens start at 0ms!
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

  const [backdropOpacity] = useState(() => new Animated.Value(0));
  const [translateY] = useState(() => new Animated.Value(SHEET_TRAVEL_Y));

  // Hardware Android back button closes the open sheet cleanly
  useEffect(() => {
    if (!visible || Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [visible, onClose]);

  useEffect(() => {
    let rafId: number | null = null;

    const runOpen = () => {
      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 140,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: 0,
          duration: 250,
          easing: IOS_SHEET_OPEN_EASE,
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (finished && deferHeavyContent) {
          setContentReady(true);
        }
      });
    };

    if (visible) {
      backdropOpacity.stopAnimation();
      translateY.stopAnimation();
      backdropOpacity.setValue(0);
      translateY.setValue(SHEET_TRAVEL_Y);

      if (isWarmRef.current) {
        // Already warm-mounted: start immediately on Frame 0 (0ms delay!)
        runOpen();
      } else {
        // First mount: single rAF lets Portal commit, then marks warm for 0ms subsequent opens
        rafId = requestAnimationFrame(() => {
          isWarmRef.current = true;
          runOpen();
        });
      }
    } else if (isShowing) {
      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 0,
          duration: 130,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: SHEET_TRAVEL_Y,
          duration: 145,
          easing: IOS_SHEET_CLOSE_EASE,
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (finished) {
          setIsShowing(false);
          if (deferHeavyContent) setContentReady(false);
        }
      });
    }

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [visible, isShowing, deferHeavyContent, backdropOpacity, translateY]);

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
        {/* Stationary dim overlay — ONLY layer animating opacity */}
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: isDark
                ? 'rgba(4, 10, 24, 0.36)'
                : 'rgba(15, 23, 42, 0.18)',
              opacity: backdropOpacity,
            },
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
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

          {/* Physical solid sheet: opacity stays 1 (zero Android alpha-blending cost!) */}
          <Animated.View
            renderToHardwareTextureAndroid
            style={[
              styles.sheet,
              {
                maxHeight: sheetMaxHeight,
                backgroundColor: palette.surfaceElevated,
                borderColor: palette.border,
                shadowColor: isDark ? '#000000' : '#111827',
                transform: [{ translateY }],
              },
            ]}
          >
            <View
              style={[
                styles.grabber,
                {
                  backgroundColor: isDark
                    ? 'rgba(148, 163, 184, 0.32)'
                    : 'rgba(148, 163, 184, 0.38)',
                },
              ]}
            />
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
    paddingTop: 10,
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
  grabber: {
    width: 38,
    height: 4,
    borderRadius: 99,
    alignSelf: 'center',
    marginBottom: 12,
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
