import React, { useEffect, useState } from 'react';
import {
  Image,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import Reanimated, {
  Easing,
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText as Text } from '@/components/AppText';
import { useTheme } from '@/store/AppContext';
import { FONTS } from '@/theme/typography';
import { playCompletionChime } from '@/utils/notifications';

const CAT_FRAME_1 = require('../../assets/dancing-cat-1.jpg');
const CAT_FRAME_2 = require('../../assets/dancing-cat-2.jpg');

const CONFETTI_COLORS = [
  '#FB7185', // rose pink
  '#F472B6', // sakura pink
  '#FBBF24', // warm gold
  '#C084FC', // soft lavender
  '#38BDF8', // sky blue
  '#34D399', // mint green
  '#FDBA74', // peach
];

interface ConfettiSpec {
  id: number;
  xPct: number;
  size: number;
  isRibbon: boolean;
  emoji?: string;
  color: string;
  delay: number;
  duration: number;
  sway: number;
  spinDir: 1 | -1;
}

const CONFETTI_SPECS: ConfettiSpec[] = Array.from({ length: 34 }, (_, i) => {
  const mod = i % 9;
  const emoji = mod === 0 ? '🌸' : mod === 4 ? '💖' : mod === 7 ? '✨' : undefined;
  return {
    id: i,
    xPct: ((i * 29 + 7) % 94) + 3,
    size: emoji ? 16 + (i % 3) * 4 : 8 + (i % 4) * 3,
    isRibbon: !emoji && i % 2 === 0,
    emoji,
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    delay: (i * 137) % 2400,
    duration: 2700 + (i % 6) * 420,
    sway: 14 + (i % 4) * 9,
    spinDir: i % 2 === 0 ? 1 : -1,
  };
});

const ConfettiPiece = React.memo(function ConfettiPiece({
  spec,
  screenW,
  screenH,
}: {
  spec: ConfettiSpec;
  screenW: number;
  screenH: number;
}) {
  const y = useSharedValue(-40);
  const sway = useSharedValue(0);
  const spin = useSharedValue(0);

  useEffect(() => {
    y.set(
      withDelay(
        spec.delay,
        withRepeat(
          withTiming(screenH + 60, {
            duration: spec.duration,
            easing: Easing.linear,
          }),
          -1,
          false
        )
      )
    );
    sway.set(
      withDelay(
        spec.delay,
        withRepeat(
          withSequence(
            withTiming(spec.sway, {
              duration: spec.duration * 0.25,
              easing: Easing.inOut(Easing.sin),
            }),
            withTiming(-spec.sway, {
              duration: spec.duration * 0.5,
              easing: Easing.inOut(Easing.sin),
            }),
            withTiming(0, {
              duration: spec.duration * 0.25,
              easing: Easing.inOut(Easing.sin),
            })
          ),
          -1,
          false
        )
      )
    );
    spin.set(
      withDelay(
        spec.delay,
        withRepeat(
          withTiming(360 * spec.spinDir, {
            duration: 1400 + (spec.id % 5) * 320,
            easing: Easing.linear,
          }),
          -1,
          false
        )
      )
    );
  }, [screenH, spec, spin, sway, y]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: y.value },
      { translateX: sway.value },
      { rotate: `${spin.value}deg` },
    ],
  }));

  const leftPx = (spec.xPct / 100) * screenW;

  if (spec.emoji) {
    return (
      <Reanimated.View
        pointerEvents="none"
        style={[styles.confettiNode, { left: leftPx }, animStyle]}
      >
        <Text style={{ fontSize: spec.size }}>{spec.emoji}</Text>
      </Reanimated.View>
    );
  }

  return (
    <Reanimated.View
      pointerEvents="none"
      style={[
        styles.confettiNode,
        {
          left: leftPx,
          width: spec.isRibbon ? spec.size * 0.65 : spec.size,
          height: spec.isRibbon ? spec.size * 1.45 : spec.size,
          borderRadius: spec.isRibbon ? 3 : spec.size / 2,
          backgroundColor: spec.color,
        },
        animStyle,
      ]}
    />
  );
});

const DancingCatMeme = React.memo(function DancingCatMeme({
  isDark,
}: {
  isDark: boolean;
}) {
  const [frameIndex, setFrameIndex] = useState<0 | 1>(0);
  const hopY = useSharedValue(0);
  const tilt = useSharedValue(-5);
  const scaleX = useSharedValue(1);
  const scaleY = useSharedValue(1);
  const noteY = useSharedValue(0);

  useEffect(() => {
    // 2-frame dancing cat meme beat loop (pre-mounted images -> 0ms decode flicker)
    const timer = setInterval(() => {
      setFrameIndex((prev) => (prev === 0 ? 1 : 0));
    }, 260);

    hopY.set(
      withRepeat(
        withSequence(
          withTiming(-12, { duration: 130, easing: Easing.out(Easing.quad) }),
          withTiming(0, { duration: 130, easing: Easing.in(Easing.quad) })
        ),
        -1,
        false
      )
    );
    tilt.set(
      withRepeat(
        withSequence(
          withTiming(6, { duration: 260, easing: Easing.inOut(Easing.quad) }),
          withTiming(-6, { duration: 260, easing: Easing.inOut(Easing.quad) })
        ),
        -1,
        false
      )
    );
    scaleX.set(
      withRepeat(
        withSequence(
          withTiming(0.95, { duration: 130, easing: Easing.out(Easing.quad) }),
          withTiming(1.05, { duration: 130, easing: Easing.in(Easing.quad) })
        ),
        -1,
        false
      )
    );
    scaleY.set(
      withRepeat(
        withSequence(
          withTiming(1.05, { duration: 130, easing: Easing.out(Easing.quad) }),
          withTiming(0.95, { duration: 130, easing: Easing.in(Easing.quad) })
        ),
        -1,
        false
      )
    );
    noteY.set(
      withRepeat(
        withSequence(
          withTiming(-8, { duration: 520, easing: Easing.inOut(Easing.sin) }),
          withTiming(4, { duration: 520, easing: Easing.inOut(Easing.sin) })
        ),
        -1,
        false
      )
    );

    return () => clearInterval(timer);
  }, [hopY, noteY, scaleX, scaleY, tilt]);

  const catStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: hopY.value },
      { rotate: `${tilt.value}deg` },
      { scaleX: scaleX.value },
      { scaleY: scaleY.value },
    ],
  }));

  const floatBadgeStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: noteY.value }],
  }));

  return (
    <View style={styles.catStage}>
      {/* Soft pastel halo behind the dancing cat */}
      <View
        style={[
          styles.catHalo,
          {
            backgroundColor: isDark
              ? 'rgba(244, 114, 182, 0.20)'
              : 'rgba(251, 113, 133, 0.18)',
            borderColor: isDark
              ? 'rgba(244, 114, 182, 0.42)'
              : 'rgba(244, 114, 182, 0.36)',
          },
        ]}
      />

      <Reanimated.View style={[styles.catFrame, catStyle]}>
        <Image
          source={CAT_FRAME_1}
          style={[styles.catImg, { opacity: frameIndex === 0 ? 1 : 0 }]}
          resizeMode="cover"
        />
        <Image
          source={CAT_FRAME_2}
          style={[
            styles.catImg,
            StyleSheet.absoluteFill,
            { opacity: frameIndex === 1 ? 1 : 0 },
          ]}
          resizeMode="cover"
        />
      </Reanimated.View>

      <Reanimated.View style={[styles.floatLeft, floatBadgeStyle]}>
        <Text style={styles.floatEmoji}>🌸</Text>
      </Reanimated.View>
      <Reanimated.View style={[styles.floatRight, floatBadgeStyle]}>
        <Text style={styles.floatEmoji}>💖</Text>
      </Reanimated.View>
    </View>
  );
});

interface SpecialWelcomeOverlayProps {
  displayName: string;
  onStartNow: () => void;
  onSeeGuide?: () => void;
}

export function SpecialWelcomeOverlay({
  displayName,
  onStartNow,
  onSeeGuide,
}: SpecialWelcomeOverlayProps) {
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: screenW, height: screenH } = useWindowDimensions();
  const isDark = palette.mode === 'dark';

  useEffect(() => {
    if (Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
    playCompletionChime();
  }, []);

  const handlePrimaryPress = () => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }
    onStartNow();
  };

  return (
    <LinearGradient
      colors={
        isDark
          ? ['#1C1124', '#131626', '#0D1321']
          : ['#FFF0F6', '#FFF7FA', '#F2F6FF']
      }
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[
        styles.root,
        {
          paddingTop: Math.max(insets.top, 20) + 12,
          paddingBottom: Math.max(insets.bottom, 20) + 16,
        },
      ]}
    >
      {/* Full-screen 120Hz falling confetti, sakura blossoms & hearts */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {CONFETTI_SPECS.map((spec) => (
          <ConfettiPiece
            key={spec.id}
            spec={spec}
            screenW={screenW}
            screenH={screenH}
          />
        ))}
      </View>

      <Reanimated.View
        entering={FadeIn.duration(360)}
        style={[
          styles.card,
          {
            backgroundColor: isDark
              ? 'rgba(26, 22, 38, 0.92)'
              : 'rgba(255, 255, 255, 0.94)',
            borderColor: isDark
              ? 'rgba(244, 114, 182, 0.35)'
              : 'rgba(244, 114, 182, 0.28)',
          },
        ]}
      >
        <View
          style={[
            styles.pillBadge,
            {
              backgroundColor: isDark
                ? 'rgba(244, 114, 182, 0.18)'
                : 'rgba(251, 113, 133, 0.14)',
            },
          ]}
        >
          <Text style={[styles.pillText, { color: isDark ? '#F9A8D4' : '#DB2777' }]}>
            ✨ {displayName} için özel karşılama ✨
          </Text>
        </View>

        <DancingCatMeme isDark={isDark} />

        <Reanimated.View
          entering={FadeInDown.delay(140).duration(380)}
          style={styles.textBlock}
        >
          <Text
            style={[
              styles.headline,
              { color: isDark ? '#FDF2F8' : '#831843' },
            ]}
          >
            Hoş Geldin Sevdiğim 💖
          </Text>
          <Text
            style={[
              styles.subtext,
              { color: isDark ? '#E2D4EC' : '#6B4E5E' },
            ]}
          >
            Seni burada görmek çok güzel! Her günün neşeyle, huzurla ve tatlı
            sürprizlerle dolsun 🌸
          </Text>
        </Reanimated.View>

        <Pressable
          onPress={handlePrimaryPress}
          style={({ pressed }) => [
            styles.primaryBtnWrap,
            pressed && styles.pressed,
          ]}
        >
          <LinearGradient
            colors={['#EC4899', '#F43F5E']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.primaryBtn}
          >
            <Text style={styles.primaryBtnText}>Başlayalım 🌸</Text>
            <Ionicons name="heart" size={16} color="#FFFFFF" />
          </LinearGradient>
        </Pressable>

        {onSeeGuide && (
          <Pressable
            onPress={onSeeGuide}
            hitSlop={8}
            style={({ pressed }) => [styles.guideLink, pressed && styles.pressed]}
          >
            <Text
              style={[
                styles.guideLinkText,
                { color: isDark ? '#F9A8D4' : '#BE185D' },
              ]}
            >
              Önce kısa rehberi gör ›
            </Text>
          </Pressable>
        )}
      </Reanimated.View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 22,
    overflow: 'hidden',
  },
  confettiNode: {
    position: 'absolute',
    top: 0,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 30,
    borderWidth: 1.5,
    paddingHorizontal: 24,
    paddingVertical: 28,
    alignItems: 'center',
    shadowColor: '#EC4899',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.16,
    shadowRadius: 28,
    elevation: 10,
  },
  pillBadge: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    marginBottom: 18,
  },
  pillText: {
    fontSize: 12,
    fontFamily: FONTS.bodyBold,
    letterSpacing: 0.2,
  },
  catStage: {
    width: 210,
    height: 210,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  catHalo: {
    position: 'absolute',
    width: 196,
    height: 196,
    borderRadius: 98,
    borderWidth: 2,
  },
  catFrame: {
    width: 174,
    height: 174,
    borderRadius: 87,
    overflow: 'hidden',
    backgroundColor: '#FFF0F5',
    borderWidth: 3,
    borderColor: '#FFFFFF',
    shadowColor: '#EC4899',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 14,
    elevation: 6,
  },
  catImg: {
    width: '100%',
    height: '100%',
  },
  floatLeft: {
    position: 'absolute',
    left: 6,
    top: 22,
  },
  floatRight: {
    position: 'absolute',
    right: 6,
    bottom: 24,
  },
  floatEmoji: {
    fontSize: 22,
  },
  textBlock: {
    alignItems: 'center',
    gap: 8,
    marginBottom: 22,
  },
  headline: {
    fontSize: 27,
    fontFamily: FONTS.pageTitleHeavy,
    letterSpacing: -0.5,
    textAlign: 'center',
  },
  subtext: {
    fontSize: 14,
    fontFamily: FONTS.bodyMedium,
    lineHeight: 21,
    textAlign: 'center',
    paddingHorizontal: 6,
  },
  primaryBtnWrap: {
    width: '100%',
    borderRadius: 16,
    overflow: 'hidden',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 15,
    borderRadius: 16,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontFamily: FONTS.bodyBold,
  },
  guideLink: {
    marginTop: 14,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  guideLinkText: {
    fontSize: 13,
    fontFamily: FONTS.bodySemiBold,
  },
  pressed: {
    opacity: 0.78,
    transform: [{ scale: 0.98 }],
  },
});
