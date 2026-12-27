import React, { useCallback, useState } from 'react';
import {
  LayoutChangeEvent,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  interpolateColor,
  runOnJS,
  type SharedValue,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { IosBlurView as BlurView } from '@/components/IosBlurView';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useModalStore, useTheme } from '@/store/AppContext';
import { FONTS } from '@/theme/typography';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

export interface DockTabItem {
  key: 'index' | 'finance' | 'calendar' | 'profile';
  label: string;
  icon: IconName;
  activeIcon: IconName;
}

export const DOCK_TABS: readonly DockTabItem[] = [
  { key: 'index', label: 'Zincir', icon: 'link-outline', activeIcon: 'link' },
  { key: 'finance', label: 'Cüzdan', icon: 'wallet-outline', activeIcon: 'wallet' },
  { key: 'calendar', label: 'Takvim', icon: 'calendar-outline', activeIcon: 'calendar' },
  { key: 'profile', label: 'Profil', icon: 'person-outline', activeIcon: 'person' },
];

const DOCK_PADDING = 5;
const DOCK_HEIGHT = 57;
const CENTER_SLOT_WIDTH = 56;

interface DockTabButtonProps {
  tab: DockTabItem;
  index: number;
  focused: boolean;
  scrollProgress: SharedValue<number>;
  activeColor: string;
  inactiveColor: string;
  onPress: () => void;
}

/**
 * 120Hz scroll-driven tab button:
 * - Label color smoothly interpolates via Reanimated interpolateColor as the droplet glides over it
 * - Icon cross-fades between outline (inactive) and filled blue (active) directly on the UI thread
 */
const DockTabButton = React.memo(function DockTabButton({
  tab,
  index,
  focused,
  scrollProgress,
  activeColor,
  inactiveColor,
  onPress,
}: DockTabButtonProps) {
  const activeIconStyle = useAnimatedStyle(() => {
    const dist = Math.abs(scrollProgress.value - index);
    return {
      opacity: interpolate(dist, [0, 0.72], [1, 0], Extrapolation.CLAMP),
    };
  });

  const inactiveIconStyle = useAnimatedStyle(() => {
    const dist = Math.abs(scrollProgress.value - index);
    return {
      opacity: interpolate(dist, [0, 0.72], [0, 1], Extrapolation.CLAMP),
    };
  });

  const labelColorStyle = useAnimatedStyle(() => {
    const dist = Math.min(1, Math.abs(scrollProgress.value - index));
    return {
      color: interpolateColor(dist, [0, 0.72], [activeColor, inactiveColor]),
    };
  });

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={focused ? { selected: true } : {}}
      accessibilityLabel={tab.label}
      onPress={onPress}
      style={styles.tabButton}
    >
      <View style={styles.iconStack}>
        <Animated.View style={[styles.iconLayer, inactiveIconStyle]}>
          <Ionicons name={tab.icon} size={24} color={inactiveColor} />
        </Animated.View>
        <Animated.View style={[styles.iconLayer, activeIconStyle]}>
          <Ionicons name={tab.activeIcon} size={24} color={activeColor} />
        </Animated.View>
      </View>
      <Animated.Text
        numberOfLines={1}
        maxFontSizeMultiplier={1.08}
        style={[styles.tabLabel, labelColorStyle]}
      >
        {tab.label}
      </Animated.Text>
    </Pressable>
  );
});

interface LiquidGlassDockProps {
  activeIndex: number;
  scrollProgress: SharedValue<number>;
  onSelectTab: (index: number) => void;
}

export const LiquidGlassDock = React.memo(function LiquidGlassDock({
  activeIndex,
  scrollProgress,
  onSelectTab,
}: LiquidGlassDockProps) {
  const insets = useSafeAreaInsets();
  const { palette } = useTheme();
  const { activeModal, setActiveModal } = useModalStore();
  const [dockWidth, setDockWidth] = useState(0);
  const tabWidthSV = useSharedValue(0);

  const triggerSelectionHaptic = useCallback(() => {
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
  }, []);

  // Trigger crisp haptic the exact millisecond the swipe crosses the 50% (0.5) threshold
  useAnimatedReaction(
    () => Math.round(scrollProgress.value),
    (current, previous) => {
      if (previous !== null && current !== previous) {
        runOnJS(triggerSelectionHaptic)();
      }
    },
    [triggerSelectionHaptic]
  );

  const innerWidth = Math.max(0, dockWidth - DOCK_PADDING * 2);
  const tabWidth = innerWidth > CENTER_SLOT_WIDTH ? (innerWidth - CENTER_SLOT_WIDTH) / 4 : 0;
  const useNativeLiquidGlass = Platform.OS === 'ios' && isLiquidGlassAvailable();
  const activeRouteName = DOCK_TABS[activeIndex]?.key ?? 'index';
  const isQuickMenuOpen =
    activeModal === 'quickMenuHabits' ||
    activeModal === 'quickMenuFinance' ||
    activeModal === 'quickMenuAll';
  const isDark = palette.mode === 'dark';

  // 1:1 UI-thread finger tracking directly bound to native PagerView scrollProgress (0..3)
  const dropletAnimStyle = useAnimatedStyle(() => {
    const w = tabWidthSV.value;
    if (w <= 0) {
      return { transform: [{ translateX: 0 }] };
    }
    const x = interpolate(
      scrollProgress.value,
      [0, 1, 2, 3],
      [0, w, 2 * w + CENTER_SLOT_WIDTH, 3 * w + CENTER_SLOT_WIDTH],
      Extrapolation.CLAMP
    );
    return {
      transform: [{ translateX: x }],
    };
  });

  const handleLayout = (event: LayoutChangeEvent) => {
    const w = event.nativeEvent.layout.width;
    setDockWidth(w);
    const nextInner = Math.max(0, w - DOCK_PADDING * 2);
    const nextTabW = nextInner > CENTER_SLOT_WIDTH ? (nextInner - CENTER_SLOT_WIDTH) / 4 : 0;
    tabWidthSV.set(nextTabW);
  };

  const handleCenterAddPress = () => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }
    if (isQuickMenuOpen) {
      setActiveModal('none');
      return;
    }
    if (activeRouteName === 'index') {
      setActiveModal('quickMenuHabits');
    } else if (activeRouteName === 'finance') {
      setActiveModal('quickMenuFinance');
    } else if (activeRouteName === 'calendar') {
      setActiveModal('recurring');
    } else {
      setActiveModal('quickMenuAll');
    }
  };

  const bottomOffset = Math.max(insets.bottom, 12) + 4;
  const leftTabs = DOCK_TABS.slice(0, 2);
  const rightTabs = DOCK_TABS.slice(2, 4);

  const renderTabButton = (tab: DockTabItem, idx: number) => {
    const focused = activeIndex === idx;

    const onPress = () => {
      if (isQuickMenuOpen) setActiveModal('none');
      if (!focused) {
        onSelectTab(idx);
      }
    };

    return (
      <DockTabButton
        key={tab.key}
        tab={tab}
        index={idx}
        focused={focused}
        scrollProgress={scrollProgress}
        activeColor={palette.blue}
        inactiveColor={palette.muted}
        onPress={onPress}
      />
    );
  };

  const renderDockContent = () => (
    <View style={styles.innerRow} onLayout={handleLayout}>
      {/* Inner top specular glass rim so the dock gleams while the outer border stays sharp on every background */}
      <View
        pointerEvents="none"
        style={[
          styles.dockTopSpecular,
          {
            backgroundColor: isDark
              ? 'rgba(191, 219, 254, 0.26)'
              : 'rgba(255, 255, 255, 0.92)',
          },
        ]}
      />

      {/* Sliding Liquid Water-Droplet Active Pill */}
      {tabWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.dropletWrapper,
            { width: tabWidth },
            dropletAnimStyle,
          ]}
        >
          <LinearGradient
            colors={[palette.dropletTop, palette.dropletMid, palette.dropletBottom]}
            start={{ x: 0.15, y: 0 }}
            end={{ x: 0.85, y: 1 }}
            style={[styles.dropletPill, { borderColor: palette.dropletBorder }]}
          >
            <View
              style={[
                styles.dropletHighlight,
                {
                  backgroundColor: isDark
                    ? 'rgba(255, 255, 255, 0.20)'
                    : 'rgba(255, 255, 255, 0.72)',
                },
              ]}
            />
          </LinearGradient>
        </Animated.View>
      )}

      {leftTabs.map((tab, i) => renderTabButton(tab, i))}
      <View style={styles.centerSpacer} pointerEvents="none" />
      {rightTabs.map((tab, i) => renderTabButton(tab, i + 2))}
    </View>
  );

  // Cohesive Translucent Liquid-Glass Blue Water-Drop '+' Button (harmonized with the dock)
  const orbGradientColors: readonly [string, string, string] = isDark
    ? [
        'rgba(125, 211, 252, 0.36)',
        'rgba(56, 152, 255, 0.28)',
        'rgba(37, 99, 235, 0.42)',
      ]
    : [
        'rgba(255, 255, 255, 0.82)',
        'rgba(147, 197, 253, 0.50)',
        'rgba(0, 122, 255, 0.28)',
      ];

  const renderCenterOrbInner = () => (
    <LinearGradient
      colors={orbGradientColors}
      start={{ x: 0.18, y: 0 }}
      end={{ x: 0.84, y: 1 }}
      style={styles.centerOrbGradient}
    >
      <View
        style={[
          styles.orbSpecularTop,
          {
            backgroundColor: isDark
              ? 'rgba(255, 255, 255, 0.24)'
              : 'rgba(255, 255, 255, 0.85)',
          },
        ]}
      />
      <Ionicons
        name={isQuickMenuOpen ? 'close' : 'add'}
        size={31}
        color={isDark ? '#E0F2FE' : '#0066E6'}
      />
    </LinearGradient>
  );

  return (
    <View pointerEvents="box-none" style={[styles.outerContainer, { bottom: bottomOffset }]}>
      <View style={styles.dockAnchor}>
        {/* Main Floating Liquid Glass Pill */}
        <View
          style={[
            styles.shadowShell,
            { shadowColor: isDark ? '#000000' : '#0D3482' },
          ]}
        >
          {useNativeLiquidGlass ? (
            <GlassView
              glassEffectStyle="regular"
              tintColor={palette.dockTint}
              isInteractive
              colorScheme={palette.mode}
              style={[styles.glassSurface, { borderColor: palette.dockBorder }]}
            >
              {renderDockContent()}
            </GlassView>
          ) : Platform.OS === 'ios' ? (
            <BlurView
              intensity={75}
              tint={isDark ? 'systemChromeMaterialDark' : 'systemChromeMaterialLight'}
              style={[styles.glassSurface, { borderColor: palette.dockBorder }]}
            >
              <LinearGradient
                colors={[palette.dockFallbackTop, palette.dockFallbackBottom]}
                start={{ x: 0, y: 0 }}
                end={{ x: 0, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
              {renderDockContent()}
            </BlurView>
          ) : (
            /* Android: crisp frosted translucent glass layer without real-time dimezisBlurView GPU overdraw! */
            <View
              style={[
                styles.glassSurface,
                {
                  borderColor: palette.dockBorder,
                  backgroundColor: isDark
                    ? 'rgba(18, 24, 36, 0.94)'
                    : 'rgba(248, 250, 252, 0.95)',
                },
              ]}
            >
              <LinearGradient
                colors={[palette.dockFallbackTop, palette.dockFallbackBottom]}
                start={{ x: 0, y: 0 }}
                end={{ x: 0, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
              {renderDockContent()}
            </View>
          )}
        </View>

        {/* Harmonized Gently-Lifted Liquid Glass Water-Drop '+' Button */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Yeni Ekle"
          onPress={handleCenterAddPress}
          style={({ pressed }) => [
            styles.centerOrbWrap,
            {
              shadowColor: isDark ? '#007AFF' : '#0D3482',
            },
            pressed && styles.centerOrbPressed,
          ]}
        >
          {useNativeLiquidGlass ? (
            <GlassView
              glassEffectStyle="regular"
              tintColor={
                isDark ? 'rgba(56, 152, 255, 0.28)' : 'rgba(186, 230, 253, 0.55)'
              }
              isInteractive
              colorScheme={palette.mode}
              style={[
                styles.centerOrbShell,
                {
                  borderColor: isDark
                    ? 'rgba(147, 197, 253, 0.52)'
                    : 'rgba(0, 102, 230, 0.28)',
                },
              ]}
            >
              {renderCenterOrbInner()}
            </GlassView>
          ) : Platform.OS === 'ios' ? (
            <BlurView
              intensity={65}
              tint={isDark ? 'systemChromeMaterialDark' : 'systemChromeMaterialLight'}
              style={[
                styles.centerOrbShell,
                {
                  borderColor: isDark
                    ? 'rgba(147, 197, 253, 0.52)'
                    : 'rgba(0, 102, 230, 0.28)',
                },
              ]}
            >
              {renderCenterOrbInner()}
            </BlurView>
          ) : (
            <View
              style={[
                styles.centerOrbShell,
                {
                  backgroundColor: isDark
                    ? 'rgba(19, 34, 62, 0.92)'
                    : 'rgba(235, 246, 255, 0.94)',
                  borderColor: isDark
                    ? 'rgba(147, 197, 253, 0.52)'
                    : 'rgba(0, 102, 230, 0.28)',
                },
              ]}
            >
              {renderCenterOrbInner()}
            </View>
          )}
        </Pressable>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  outerContainer: {
    position: 'absolute',
    left: 22,
    right: 22,
    alignItems: 'center',
    zIndex: 50,
  },
  dockAnchor: {
    width: '100%',
    maxWidth: 364,
    position: 'relative',
    alignItems: 'center',
  },
  shadowShell: {
    width: '100%',
    borderRadius: 28,
    ...Platform.select({
      ios: {
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.22,
        shadowRadius: 20,
      },
      android: {
        elevation: 12,
      },
      default: {
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.18,
        shadowRadius: 20,
      },
    }),
  },
  glassSurface: {
    height: DOCK_HEIGHT,
    borderRadius: 28,
    overflow: 'hidden',
    borderWidth: 1.4,
  },
  dockTopSpecular: {
    position: 'absolute',
    top: 0,
    left: 22,
    right: 22,
    height: 1.2,
    borderRadius: 99,
    zIndex: 1,
  },
  innerRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    padding: DOCK_PADDING,
    position: 'relative',
  },
  dropletWrapper: {
    position: 'absolute',
    top: DOCK_PADDING,
    bottom: DOCK_PADDING,
    left: DOCK_PADDING,
  },
  dropletPill: {
    flex: 1,
    borderRadius: 23,
    borderWidth: 1,
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#007AFF',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 8,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  dropletHighlight: {
    position: 'absolute',
    top: 3,
    left: '16%',
    right: '16%',
    height: '34%',
    borderRadius: 99,
  },
  tabButton: {
    flex: 1,
    flexBasis: 0,
    height: DOCK_HEIGHT - DOCK_PADDING * 2,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1.5,
    zIndex: 2,
  },
  iconStack: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconLayer: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerSpacer: {
    width: CENTER_SLOT_WIDTH,
  },
  tabLabel: {
    width: '100%',
    textAlign: 'center',
    fontSize: 9.5,
    lineHeight: 12,
    fontFamily: FONTS.bodySemiBold,
    includeFontPadding: false,
    letterSpacing: 0,
  },
  centerOrbWrap: {
    position: 'absolute',
    top: -13,
    zIndex: 20,
    ...Platform.select({
      ios: {
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.26,
        shadowRadius: 14,
      },
      android: {
        elevation: 8,
      },
      default: {
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.24,
        shadowRadius: 14,
      },
    }),
  },
  centerOrbPressed: {
    transform: [{ scale: 0.93 }],
  },
  centerOrbShell: {
    width: 52,
    height: 52,
    borderRadius: 26,
    overflow: 'hidden',
    borderWidth: 1.2,
  },
  centerOrbGradient: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orbSpecularTop: {
    position: 'absolute',
    top: 3,
    left: 10,
    right: 10,
    height: 16,
    borderRadius: 14,
  },
});
