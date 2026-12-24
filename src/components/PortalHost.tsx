import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useState,
} from 'react';
import { StyleSheet, View } from 'react-native';

interface PortalEntry {
  id: string;
  node: React.ReactNode;
}

interface PortalContextValue {
  mount: (id: string, node: React.ReactNode) => void;
  unmount: (id: string) => void;
}

const PortalContext = createContext<PortalContextValue | null>(null);

/**
 * Zero-dependency root Portal provider + host:
 * Renders floating sheets/overlays at the root _layout.tsx level ABOVE <Stack> & <LiquidGlassDock>,
 * eliminating Android native <Modal> Dialog creation latency (0ms!) and keeping keyboard layout
 * 100% consistent inside the main Activity window.
 */
export function PortalProvider({ children }: { children: React.ReactNode }) {
  const [entries, setEntries] = useState<PortalEntry[]>([]);

  const mount = useCallback((id: string, node: React.ReactNode) => {
    setEntries((prev) => {
      const idx = prev.findIndex((e) => e.id === id);
      if (idx === -1) return [...prev, { id, node }];
      const next = [...prev];
      next[idx] = { id, node };
      return next;
    });
  }, []);

  const unmount = useCallback((id: string) => {
    setEntries((prev) => {
      if (!prev.some((e) => e.id === id)) return prev;
      return prev.filter((e) => e.id !== id);
    });
  }, []);

  const ctx = useMemo<PortalContextValue>(() => ({ mount, unmount }), [mount, unmount]);

  return (
    <PortalContext.Provider value={ctx}>
      {children}
      {entries.length > 0 && (
        <View style={styles.portalHost} pointerEvents="box-none">
          {entries.map((entry) => (
            <React.Fragment key={entry.id}>{entry.node}</React.Fragment>
          ))}
        </View>
      )}
    </PortalContext.Provider>
  );
}

export function Portal({ children }: { children: React.ReactNode }) {
  const ctx = useContext(PortalContext);
  const id = useId();

  useEffect(() => {
    if (!ctx) return;
    ctx.mount(id, children);
  }, [ctx, id, children]);

  useEffect(() => {
    if (!ctx) return;
    return () => ctx.unmount(id);
  }, [ctx, id]);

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
