import React, { useCallback, useEffect, useState } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  type LayoutChangeEvent,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useKeyboardScroll } from '@/hooks/useKeyboardScroll';
import { useTheme } from '@/store/AppContext';

interface SoftSheetModalProps {
  visible: boolean;
  onClose: () => void;
  /** Wrap content in a keyboard-aware auto-scrolling ScrollView (default: true). */
  scrollable?: boolean;
  children: React.ReactNode;
}

/**
 * Soft, silky floating sheet modal with true cross-platform Keyboard Avoidance & Auto-Scroll:
 * - Tracks live keyboard height cleanly even inside Android translucent Modals
 * - Dynamically constrains sheet maxHeight between top SafeArea & keyboard top
 * - Scrollable when shrunk by keyboard and auto-scrolls focused TextInputs above the keyboard
 */
export function SoftSheetModal({
  visible,
  onClose,
  scrollable = true,
  children,
}: SoftSheetModalProps) {
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const [keepMounted, setKeepMounted] = useState(visible);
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
  }

  const [backdropOpacity] = useState(() => new Animated.Value(0));
  const [sheetOpacity] = useState(() => new Animated.Value(0));
  const [translateY] = useState(() => new Animated.Value(52));
  const [scale] = useState(() => new Animated.Value(0.985));

  useEffect(() => {
    let rafId: number | null = null;
    if (visible) {
      backdropOpacity.setValue(0);
      sheetOpacity.setValue(0);
      translateY.setValue(52);
      scale.setValue(0.985);

      // Start on next animation frame after native Modal mounts so frame 1 never drops
      rafId = requestAnimationFrame(() => {
        Animated.parallel([
          Animated.timing(backdropOpacity, {
            toValue: 1,
            duration: 250,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(sheetOpacity, {
            toValue: 1,
            duration: 230,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(translateY, {
            toValue: 0,
            duration: 310,
            easing: Easing.bezier(0.22, 1, 0.36, 1),
            useNativeDriver: true,
          }),
          Animated.timing(scale, {
            toValue: 1,
            duration: 310,
            easing: Easing.bezier(0.22, 1, 0.36, 1),
            useNativeDriver: true,
          }),
        ]).start();
      });
    } else if (keepMounted) {
      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 0,
          duration: 200,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(sheetOpacity, {
          toValue: 0,
          duration: 190,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: 36,
          duration: 210,
          easing: Easing.bezier(0.32, 0, 0.67, 0),
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 0.985,
          duration: 210,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (finished) setKeepMounted(false);
      });
    }
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [visible, keepMounted, backdropOpacity, sheetOpacity, translateY, scale]);

  if (!keepMounted && !visible) return null;

  const isDark = palette.mode === 'dark';
  const screenHeight = Dimensions.get('screen').height;
  const topSafe = Math.max(insets.top, 12);
  const bottomSafe = Math.max(insets.bottom, 12);

  // Detect whether Android adjustResize already shrank the Modal root window so we NEVER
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
    <Modal
      visible={keepMounted || visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.root} onLayout={handleRootLayout}>
        {/* Subtle stationary dim overlay — fades gently in place, never slides */}
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: isDark
                ? 'rgba(4, 10, 24, 0.34)'
                : 'rgba(15, 23, 42, 0.16)',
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
            {scrollable ? (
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
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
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
        elevation: 16,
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
});
