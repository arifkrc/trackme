import React, { createContext, useContext } from 'react';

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

/** Returns the currently visible tab index (0..3) so ambient animations pause completely off-screen. */
export function useActiveTabIndex(): number {
  return useContext(ActiveTabContext);
}

/**
 * Reads the tab-scoped AppContext provided by <TabIsolationProvider>.
 * Off-screen PagerView tabs are frozen at the Provider boundary so neither this hook
 * nor child useTheme() consumers (SVGs, calendar grids, etc.) re-render off-screen.
 */
export function useFocusedStore(_tabIndex?: number): AppContextValue {
  return useAppStore();
}
