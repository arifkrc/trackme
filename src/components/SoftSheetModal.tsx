import React, { useCallback, useEffect, useState } from 'react';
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
  /** Defer heavy body mount by 1 animation frame so spring launch never drops frames 1–2. */
  deferHeavyContent?: boolean;
  children: React.ReactNode;
}

/**
 * Root-Portal Floating Sheet Modal (0ms Android Dialog overhead!):
 * - Renders inside root <PortalHost> above <Stack> & <LiquidGlassDock> — zero native <Modal> lag
 * - Snappy native-driver spring physics (stiffness: 320, damping: 28, mass: 0.9)
 * - Hardware Android back-button dismissal via BackHandler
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
  const [keepMounted, setKeepMounted] = useState(visible);
  const [contentReady, setContentReady] = useState(!deferHeavyContent);
  const [rootHeight, setRootHeight] = useState(0);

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

  if (visible && !keepMounted) {
    setKeepMounted(true);
    if (deferHeavyContent && contentReady) {
      setContentReady(false);
    }
  }

  const [backdropOpacity] = useState(() => new Animated.Value(0));
  const [sheetOpacity] = useState(() => new Animated.Value(0));
  const [translateY] = useState(() => new Animated.Value(84));
  const [scale] = useState(() => new Animated.Value(0.985));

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
    let raf1: number | null = null;
    let raf2: number | null = null;
    let contentTimer: ReturnType<typeof setTimeout> | null = null;

    if (visible) {
      backdropOpacity.stopAnimation();
      sheetOpacity.stopAnimation();
      translateY.stopAnimation();
      scale.stopAnimation();

      backdropOpacity.setValue(0);
      sheetOpacity.setValue(0);
      translateY.setValue(84);
      scale.setValue(0.985);

      // Double rAF waits until Android Yoga layout & native Portal views finish mounting
      // so the spring glides uninterrupted from pixel 0 (zero skipped first frames!).
      raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          Animated.parallel([
            Animated.timing(backdropOpacity, {
              toValue: 1,
              duration: 190,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }),
            Animated.timing(sheetOpacity, {
              toValue: 1,
              duration: 165,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
            Animated.spring(translateY, {
              toValue: 0,
              stiffness: 320,
              damping: 28,
              mass: 0.9,
              useNativeDriver: true,
            }),
            Animated.spring(scale, {
              toValue: 1,
              stiffness: 320,
              damping: 28,
              mass: 0.9,
              useNativeDriver: true,
            }),
          ]).start();

          if (deferHeavyContent) {
            // Mount heavy body only once the sheet has visually settled -> zero mid-flight height jump!
            contentTimer = setTimeout(() => {
              setContentReady(true);
            }, 210);
          }
        });
      });
    } else if (keepMounted) {
      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 0,
          duration: 165,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(sheetOpacity, {
          toValue: 0,
          duration: 155,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: 56,
          duration: 175,
          easing: Easing.bezier(0.32, 0, 0.67, 0),
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 0.985,
          duration: 175,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (finished) {
          setKeepMounted(false);
          if (deferHeavyContent) setContentReady(false);
        }
      });
    }
    return () => {
      if (raf1 !== null) cancelAnimationFrame(raf1);
      if (raf2 !== null) cancelAnimationFrame(raf2);
      if (contentTimer !== null) clearTimeout(contentTimer);
    };
  }, [
    visible,
    keepMounted,
    deferHeavyContent,
    backdropOpacity,
    sheetOpacity,
    translateY,
    scale,
  ]);

  if (!keepMounted && !visible) return null;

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
        style={styles.root}
        onLayout={handleRootLayout}
        pointerEvents={visible ? 'auto' : 'none'}
      >
        {/* Subtle stationary dim overlay — fades gently in place */}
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

          <Animated.View
            renderToHardwareTextureAndroid
            style={[
              styles.sheet,
              {
                maxHeight: sheetMaxHeight,
                backgroundColor: palette.surfaceElevated,
                borderColor: palette.border,
                shadowColor: isDark ? '#000000' : '#111827',
                opacity: sheetOpacity,
                transform: [{ translateY }, { scale }],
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
