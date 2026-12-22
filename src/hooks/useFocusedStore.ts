import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';

import { type AppContextValue, useAppStore } from '@/store/AppContext';

/**
 * Tracks whether the current Expo Router tab screen is focused.
 * Starts false so inactive pre-mounted tabs (lazy: false) don't run expensive
 * re-renders while the user is interacting with another tab.
 */
export function useTabFocused(): boolean {
  const [focused, setFocused] = useState(false);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, [])
  );

  return focused;
}

/**
 * Returns the latest AppStore snapshot while the tab is focused (or when theme changes),
 * and freezes the returned object reference while blurred so React.memo'd tab bodies
 * skip 100% of off-screen re-renders and recomputations during animations on other tabs.
 */
export function useFocusedStore(): AppContextValue {
  const isFocused = useTabFocused();
  const live = useAppStore();
  const [rendered, setRendered] = useState<AppContextValue>(live);

  if ((isFocused || rendered.palette !== live.palette) && rendered !== live) {
    setRendered(live);
  }

  return rendered;
}
