import React, {
  createContext,
  useContext,
  useEffect,
  useId,
  useState,
  useSyncExternalStore,
} from 'react';
import { StyleSheet, View } from 'react-native';

interface PortalEntry {
  id: string;
  node: React.ReactNode;
}

class PortalStore {
  private entries: PortalEntry[] = [];
  private listeners = new Set<() => void>();

  getSnapshot = (): PortalEntry[] => this.entries;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  mount = (id: string, node: React.ReactNode): void => {
    const idx = this.entries.findIndex((e) => e.id === id);
    if (idx === -1) {
      this.entries = [...this.entries, { id, node }];
    } else {
      const next = [...this.entries];
      next[idx] = { id, node };
      this.entries = next;
    }
    this.listeners.forEach((l) => l());
  };

  unmount = (id: string): void => {
    if (!this.entries.some((e) => e.id === id)) return;
    this.entries = this.entries.filter((e) => e.id !== id);
    this.listeners.forEach((l) => l());
  };
}

const PortalStoreContext = createContext<PortalStore | null>(null);

/**
 * Isolated Portal Host layer:
 * Subscribes to PortalStore via useSyncExternalStore so opening/closing ANY modal
 * re-renders ONLY this overlay layer — ZERO re-renders on PortalProvider, RootNavigator,
 * <Stack>, or <LiquidGlassDock>!
 */
const PortalHostLayer = React.memo(function PortalHostLayer({
  store,
}: {
  store: PortalStore;
}) {
  const entries = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  if (entries.length === 0) return null;

  return (
    <View style={styles.portalHost} pointerEvents="box-none">
      {entries.map((entry) => (
        <React.Fragment key={entry.id}>{entry.node}</React.Fragment>
      ))}
    </View>
  );
});

export function PortalProvider({ children }: { children: React.ReactNode }) {
  const [store] = useState(() => new PortalStore());

  return (
    <PortalStoreContext.Provider value={store}>
      {children}
      <PortalHostLayer store={store} />
    </PortalStoreContext.Provider>
  );
}

export function Portal({ children }: { children: React.ReactNode }) {
  const store = useContext(PortalStoreContext);
  const id = useId();

  useEffect(() => {
    if (!store) return;
    store.mount(id, children);
  }, [store, id, children]);

  useEffect(() => {
    if (!store) return;
    return () => store.unmount(id);
  }, [store, id]);

  return null;
}

const styles = StyleSheet.create({
  portalHost: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 800,
    elevation: 40,
  },
});
