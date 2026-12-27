import React, { createContext, startTransition, useContext, useEffect, useState } from 'react';

import { type AppContextValue, useAppStore } from '@/store/AppContext';

const ActiveTabContext = createContext<number>(0);

export function ActiveTabProvider({
  activeIndex,
  children,
}: {
  activeIndex: number;
  children: React.ReactNode;
}) {
  return (
    <ActiveTabContext.Provider value={activeIndex}>
      {children}
    </ActiveTabContext.Provider>
  );
}

/**
 * Isolates pre-mounted PagerView tabs so ONLY the currently visible tab re-renders
 * synchronously on Frame 0 (including on Light <-> Dark theme toggles!).
 * Hidden off-screen tabs defer their theme sync via staggered startTransition
 * so heavy SVGs & 42-cell calendars NEVER freeze the active screen or Switch animations.
 */
export function useFocusedStore(tabIndex?: number): AppContextValue {
  const activeTabIndex = useContext(ActiveTabContext);
  const live = useAppStore();
  const [rendered, setRendered] = useState<AppContextValue>(live);

  const isFocused = tabIndex === undefined || activeTabIndex === tabIndex;

  // Active tab updates immediately so taps & theme switches on the visible screen feel 0ms instant!
  if (isFocused && rendered !== live) {
    setRendered(live);
  }

  // Off-screen tabs sync quietly after the active screen's frame & Switch animation settle
  useEffect(() => {
    if (isFocused || rendered === live) return;
    if (rendered.palette === live.palette) return;

    const delayMs = 90 + (tabIndex ?? 0) * 55;
    const timer = setTimeout(() => {
      startTransition(() => {
        setRendered(live);
      });
    }, delayMs);

    return () => clearTimeout(timer);
  }, [isFocused, live, rendered, tabIndex]);

  return rendered;
}
