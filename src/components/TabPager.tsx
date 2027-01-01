import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react';
import { StyleSheet, View } from 'react-native';
import PagerView, {
  type PagerViewOnPageScrollEventData,
  type PagerViewOnPageSelectedEvent,
  type PagerViewProps,
} from 'react-native-pager-view';
import Reanimated, {
  type SharedValue,
  useEvent,
  useHandler,
} from 'react-native-reanimated';

import { TabIsolationProvider } from '@/store/AppContext';
import { registerTabPager, setTabPagerModalBlocked } from '@/utils/pagerLock';

const AnimatedPagerView = Reanimated.createAnimatedComponent(PagerView);

type PageScrollHandlerMap = {
  onPageScroll: (e: PagerViewOnPageScrollEventData) => void;
};

function usePagerScrollHandler(
  handlers: PageScrollHandlerMap,
  dependencies?: unknown[]
): PagerViewProps['onPageScroll'] {
  const { doDependenciesDiffer } = useHandler(handlers, dependencies);
  const subscribeForEvents = ['onPageScroll'];

  return useEvent<PagerViewOnPageScrollEventData>(
    (event) => {
      'worklet';
      const { onPageScroll } = handlers;
      if (onPageScroll && event.eventName.endsWith('PageScroll')) {
        onPageScroll(event);
      }
    },
    subscribeForEvents,
    doDependenciesDiffer
  ) as unknown as PagerViewProps['onPageScroll'];
}

export interface TabPagerHandle {
  setPage: (index: number) => void;
}

export interface TabPagerComponentProps {
  activeIndex: number;
  backgroundColor: string;
  isAnyModalOpen: boolean;
  scrollProgress: SharedValue<number>;
  onPageSelectedIndex: (index: number) => void;
  pages: [React.ReactNode, React.ReactNode, React.ReactNode, React.ReactNode];
}

const PAGE_KEYS = ['index', 'finance', 'calendar', 'profile'] as const;

export const TabPager = forwardRef<TabPagerHandle, TabPagerComponentProps>(
  function TabPager(
    {
      activeIndex,
      backgroundColor,
      isAnyModalOpen,
      scrollProgress,
      onPageSelectedIndex,
      pages,
    },
    ref
  ) {
    const pagerRef = useRef<PagerView>(null);

    useImperativeHandle(
      ref,
      () => ({
        setPage: (index: number) => {
          pagerRef.current?.setPage(index);
        },
      }),
      []
    );

    const handlePageScroll = usePagerScrollHandler(
      {
        onPageScroll: (e) => {
          'worklet';
          scrollProgress.set(e.position + e.offset);
        },
      },
      [scrollProgress]
    );

    const handlePageSelected = useCallback(
      (e: PagerViewOnPageSelectedEvent) => {
        const nextIdx = e.nativeEvent.position;
        scrollProgress.set(nextIdx);
        onPageSelectedIndex(nextIdx);
      },
      [onPageSelectedIndex, scrollProgress]
    );

    const attachPagerRef = useCallback((node: PagerView | null) => {
      pagerRef.current = node;
      registerTabPager(node);
    }, []);

    useEffect(() => {
      setTabPagerModalBlocked(isAnyModalOpen);
    }, [isAnyModalOpen]);

    return (
      <AnimatedPagerView
        ref={attachPagerRef}
        style={[styles.pager, { backgroundColor }]}
        initialPage={0}
        offscreenPageLimit={3}
        scrollEnabled={!isAnyModalOpen}
        keyboardDismissMode="on-drag"
        onPageScroll={handlePageScroll}
        onPageSelected={handlePageSelected}
      >
        {pages.map((pageNode, idx) => (
          <View key={PAGE_KEYS[idx]} style={styles.page} collapsable={false}>
            <TabIsolationProvider
              isActive={activeIndex === idx}
              tabIndex={idx}
              activeIndex={activeIndex}
            >
              {pageNode}
            </TabIsolationProvider>
          </View>
        ))}
      </AnimatedPagerView>
    );
  }
);

const styles = StyleSheet.create({
  pager: {
    flex: 1,
  },
  page: {
    flex: 1,
  },
});
