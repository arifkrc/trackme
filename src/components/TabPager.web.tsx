import React, { forwardRef, useImperativeHandle } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Easing as ReanimatedEasing,
  type SharedValue,
  withTiming,
} from 'react-native-reanimated';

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

/**
 * Web/PWA lightweight tab container:
 * Never imports react-native-pager-view (which uses native codegenNativeCommands unavailable on Web).
 * Renders ONLY the active tab so browser RAM stays minimal.
 */
export const TabPager = forwardRef<TabPagerHandle, TabPagerComponentProps>(
  function TabPager({ activeIndex, backgroundColor, scrollProgress, pages }, ref) {
    useImperativeHandle(
      ref,
      () => ({
        setPage: (index: number) => {
          scrollProgress.set(
            withTiming(index, {
              duration: 240,
              easing: ReanimatedEasing.bezier(0.22, 1, 0.36, 1),
            })
          );
        },
      }),
      [scrollProgress]
    );

    return (
      <View style={[styles.page, { backgroundColor }]}>
        {pages[activeIndex] ?? pages[0]}
      </View>
    );
  }
);

const styles = StyleSheet.create({
  page: {
    flex: 1,
    width: '100%',
  },
});
