import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Dimensions,
  Keyboard,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  type ScrollView,
  TextInput,
} from 'react-native';

/**
 * Cross-platform (Android APK + iOS) Keyboard Avoidance & Auto-Scroll to Focused Input hook:
 * - Uses full screen height (`Dimensions.get('screen').height`) so Android `adjustResize`
 *   never double-subtracts keyboard height when computing the visible bottom edge.
 * - Automatically scrolls the attached ScrollView so any focused TextInput sits cleanly
 *   above the keyboard with comfortable breathing room.
 */
export function useKeyboardScroll(extraGap: number = 22) {
  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const scrollOffsetRef = useRef(0);
  const keyboardHeightRef = useRef(0);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  const scrollFocusedIntoView = useCallback(
    (overrideKbHeight?: number) => {
      const kbH = overrideKbHeight ?? keyboardHeightRef.current;
      if (kbH <= 0 || !scrollViewRef.current) return;

      const focused = TextInput.State.currentlyFocusedInput?.();
      if (!focused || typeof focused.measureInWindow !== 'function') return;

      const screenHeight = Dimensions.get('screen').height;
      focused.measureInWindow((_x, y, _w, h) => {
        if (!scrollViewRef.current) return;
        const visibleBottom = screenHeight - kbH - extraGap;
        const inputBottom = y + h;
        if (inputBottom > visibleBottom) {
          const delta = inputBottom - visibleBottom;
          scrollViewRef.current.scrollTo({
            y: Math.max(0, scrollOffsetRef.current + delta),
            animated: true,
          });
        }
      });
    },
    [extraGap]
  );

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      const h = e.endCoordinates?.height ?? 0;
      keyboardHeightRef.current = h;
      setKeyboardHeight(h);
      // Wait 1 layout frame after container shrinks/pads, then scroll focused input cleanly into view
      setTimeout(() => scrollFocusedIntoView(h), Platform.OS === 'ios' ? 40 : 90);
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      keyboardHeightRef.current = 0;
      setKeyboardHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [scrollFocusedIntoView]);

  const handleScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollOffsetRef.current = e.nativeEvent.contentOffset.y;
  }, []);

  const scheduleFocusScroll = useCallback(() => {
    if (keyboardHeightRef.current > 0) {
      setTimeout(() => scrollFocusedIntoView(), 80);
    }
  }, [scrollFocusedIntoView]);

  return {
    scrollViewRef,
    keyboardHeight,
    handleScroll,
    scrollFocusedIntoView,
    scheduleFocusScroll,
  };
}
