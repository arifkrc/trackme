import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { AppText as Text } from '@/components/AppText';
import { SpecialWelcomeOverlay } from '@/components/SpecialWelcomeOverlay';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useKeyboardScroll } from '@/hooks/useKeyboardScroll';
import { useTheme } from '@/store/AppContext';
import { FONTS } from '@/theme/typography';
import type { IoniconsName } from '@/types/app';
import { APPLE_EASE } from '@/utils/softMotion';
import { isSpecialUserName } from '@/utils/specialUser';

export type OnboardingMode = 'first-launch' | 'guide';

interface OnboardingGuideProps {
  visible: boolean;
  mode: OnboardingMode;
  initialName?: string;
  onComplete: (userName?: string) => void;
  onClose?: () => void;
}

interface ScreenIntroSlide {
  id: string;
  badge: string;
  title: string;
  summary: string;
  highlight: string;
  icon: IoniconsName;
  gradient: readonly [string, string, string];
}

const SCREEN_SLIDES: ScreenIntroSlide[] = [
  {
    id: 'habits',
    badge: '1 / 4 · ZİNCİR',
    title: 'Zinciri Kırma',
    summary:
      'Günlük, haftalık ve aylık alışkanlıklarını spiral zincirde takip et; halkaları tamamladıkça zincir skorun yükselsin, kopan günleri anında fark et.',
    highlight: 'Haftalık · Aylık · Yıllık görünüm',
    icon: 'link',
    gradient: ['#1D4ED8', '#007AFF', '#38BDF8'],
  },
  {
    id: 'finance',
    badge: '2 / 4 · CÜZDAN',
    title: 'Cüzdan, Kumbara & Düzenli İşlemler',
    summary:
      'Harcamalarını, düzenli gider/gelirlerini, taksitlerini ve bütçe limitlerini tek ekrandan izle; birikim kumbarana para attıkça hedeflerine yaklaş.',
    highlight: 'Birikim Kumbarası · Taksit & Düzenli Gelir',
    icon: 'wallet',
    gradient: ['#0369A1', '#0284C7', '#38BDF8'],
  },
  {
    id: 'calendar',
    badge: '3 / 4 · TAKVİM',
    title: 'Çift Modlu Geniş Takvim',
    summary:
      'Planlı ödemelerini ve tamamlanan zincir halkalarını sabit 6 satırlı geniş takvimde gör; sağ alttaki butonla Cüzdan ve Zincir takvimleri arasında anında geçiş yap.',
    highlight: 'Cüzdan takibi ↔ Zincir geçmişi',
    icon: 'calendar',
    gradient: ['#047857', '#10B981', '#38BDF8'],
  },
  {
    id: 'profile',
    badge: '4 / 4 · PROFİL & +',
    title: 'Hızlı Ekleme & Raporlar',
    summary:
      'Alt menüdeki + butonu bulunduğun ekrana özel hızlı kayıt açar; Profil altından Zincir Raporu, Cüzdan Özeti, hatırlatıcı ve yedekleme ayarlarını yönet.',
    highlight: 'Zincir Raporu · Cüzdan Pasta Grafiği',
    icon: 'sparkles',
    gradient: ['#1E3A8A', '#2563EB', '#60A5FA'],
  },
];

function OnboardingGuideContent({
  mode,
  initialName = '',
  onComplete,
  onClose,
}: Omit<OnboardingGuideProps, 'visible'>) {
  const insets = useSafeAreaInsets();
  const { palette } = useTheme();
  const { scrollViewRef, keyboardHeight, handleScroll, scheduleFocusScroll } =
    useKeyboardScroll(28);
  const isFirstLaunch = mode === 'first-launch';

  // step -1 = Name welcome step (only on first-launch), 0..3 = 4 screen summary slides
  const [step, setStep] = useState<number>(isFirstLaunch ? -1 : 0);
  const [showSpecialWelcome, setShowSpecialWelcome] = useState(false);
  const [nameInput, setNameInput] = useState(
    initialName === 'Arif K.' ? '' : initialName
  );
  const prevStepRef = useRef<number>(step);
  const [slideX] = useState(() => new Animated.Value(0));
  const [slideOpacity] = useState(() => new Animated.Value(1));

  useEffect(() => {
    const prev = prevStepRef.current;
    prevStepRef.current = step;
    if (prev === step) return;
    const dir = step > prev ? 1 : -1;
    slideX.setValue(dir * 34);
    slideOpacity.setValue(0);
    Animated.parallel([
      Animated.timing(slideX, {
        toValue: 0,
        duration: 290,
        easing: APPLE_EASE,
        useNativeDriver: true,
      }),
      Animated.timing(slideOpacity, {
        toValue: 1,
        duration: 240,
        easing: APPLE_EASE,
        useNativeDriver: true,
      }),
    ]).start();
  }, [step, slideX, slideOpacity]);

  const isDark = palette.mode === 'dark';
  const currentSlide = step >= 0 ? SCREEN_SLIDES[step] : null;
  const cleanName = nameInput.trim();

  const headerTitle = useMemo(() => {
    if (isFirstLaunch && cleanName) {
      return `Merhaba ${cleanName}`;
    }
    return 'Kullanım Rehberi';
  }, [isFirstLaunch, cleanName]);

  const handleContinueFromName = () => {
    if (!cleanName) return;
    if (isFirstLaunch && isSpecialUserName(cleanName)) {
      setShowSpecialWelcome(true);
      return;
    }
    setStep(0);
  };

  const handleNext = () => {
    if (step < SCREEN_SLIDES.length - 1) {
      setStep((s) => s + 1);
    } else {
      onComplete(isFirstLaunch ? cleanName : undefined);
    }
  };

  const handleBack = () => {
    if (step > 0) {
      setStep((s) => s - 1);
    } else if (isFirstLaunch && step === 0) {
      setStep(-1);
    }
  };

  const handleSkipOrClose = () => {
    if (isFirstLaunch) {
      onComplete(cleanName || 'Kullanıcı');
    } else if (onClose) {
      onClose();
    } else {
      onComplete();
    }
  };

  if (showSpecialWelcome) {
    return (
      <SpecialWelcomeOverlay
        displayName={cleanName}
        onStartNow={() => onComplete(cleanName)}
        onSeeGuide={() => {
          setShowSpecialWelcome(false);
          setStep(0);
        }}
      />
    );
  }

  return (
    <LinearGradient
      colors={[palette.bgGradientTop, palette.bg, palette.bgGradientBottom]}
      style={styles.screen}
    >
      <ScrollView
        ref={scrollViewRef}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        onScroll={handleScroll}
        scrollEventThrottle={32}
        onTouchEnd={scheduleFocusScroll}
        contentContainerStyle={[
          styles.inner,
          {
            flexGrow: 1,
            paddingTop: Math.max(insets.top, 16) + 8,
            paddingBottom:
              keyboardHeight > 0
                ? keyboardHeight + 24
                : Math.max(insets.bottom, 16) + 12,
          },
        ]}
      >
        {/* Top Bar */}
        <View style={styles.topBar}>
          <View style={styles.brandRow}>
            <LinearGradient
              colors={['#38BDF8', '#007AFF']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.brandMark}
            >
              <Ionicons name="link" size={16} color="#FFFFFF" />
            </LinearGradient>
            <Text style={[styles.brandName, { color: palette.ink }]}>
              {step === -1 ? 'MeTracker' : headerTitle}
            </Text>
          </View>

          {(!isFirstLaunch || step >= 0) && (
            <Pressable
              onPress={handleSkipOrClose}
              hitSlop={8}
              style={({ pressed }) => [
                styles.skipBtn,
                { backgroundColor: palette.surfaceSoft },
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.skipText, { color: palette.muted }]}>
                {isFirstLaunch ? 'Atla' : 'Kapat'}
              </Text>
            </Pressable>
          )}
        </View>

        {/* STEP -1: FIRST-LAUNCH WELCOME & NAME PROMPT */}
        {step === -1 ? (
          <Animated.View
            style={[
              styles.centerStage,
              { opacity: slideOpacity, transform: [{ translateX: slideX }] },
            ]}
          >
            <View
              style={[
                styles.welcomeCard,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                },
              ]}
            >
              <LinearGradient
                colors={['#1E40AF', '#007AFF', '#38BDF8']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.welcomeHero}
              >
                <View style={styles.welcomeHeroIcon}>
                  <Ionicons name="link" size={30} color="#FFFFFF" />
                </View>
                <Text style={styles.welcomeHeroTitle}>MeTracker&apos;a Hoş Geldin</Text>
                <Text style={styles.welcomeHeroSub}>
                  Alışkanlıklarını, harcamalarını ve takvimini tek yerden yönet.
                </Text>
              </LinearGradient>

              <View style={styles.nameBody}>
                <Text style={[styles.namePromptTitle, { color: palette.ink }]}>
                  Sana nasıl hitap edelim?
                </Text>
                <Text style={[styles.namePromptHint, { color: palette.muted }]}>
                  Tüm verilerin yalnızca bu cihazda güvenle saklanır.
                </Text>

                <TextInput
                  value={nameInput}
                  onChangeText={setNameInput}
                  maxLength={28}
                  placeholder="Adın veya takma adın (Örn: Arif)"
                  placeholderTextColor={palette.mutedLight}
                  autoFocus
                  returnKeyType="next"
                  onSubmitEditing={handleContinueFromName}
                  style={[
                    styles.nameInput,
                    {
                      backgroundColor: palette.surfaceTint,
                      borderColor: palette.border,
                      color: palette.ink,
                    },
                  ]}
                />

                <Pressable
                  onPress={handleContinueFromName}
                  disabled={!cleanName}
                  style={({ pressed }) => [
                    styles.primaryBtn,
                    {
                      backgroundColor: palette.blue,
                      opacity: cleanName ? 1 : 0.45,
                    },
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.primaryBtnText}>Devam Et</Text>
                  <Ionicons name="arrow-forward" size={17} color="#FFFFFF" />
                </Pressable>
              </View>
            </View>
          </Animated.View>
        ) : (
          /* STEPS 0..3: 4 SCREEN INTRO SUMMARY CARDS (1 CONCISE SUMMARY PER SCREEN) */
          currentSlide && (
            <View style={styles.centerStage}>
              <Animated.View
                style={[
                  styles.slideCard,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.border,
                    opacity: slideOpacity,
                    transform: [{ translateX: slideX }],
                  },
                ]}
              >
                <LinearGradient
                  colors={currentSlide.gradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.slideVisual}
                >
                  <View style={styles.slideBadgePill}>
                    <Text style={styles.slideBadgeText}>{currentSlide.badge}</Text>
                  </View>

                  <View style={styles.slideIconOrb}>
                    <Ionicons name={currentSlide.icon} size={36} color="#FFFFFF" />
                  </View>

                  <View style={styles.slideHighlightPill}>
                    <Ionicons name="checkmark-circle" size={14} color="#BAE6FD" />
                    <Text style={styles.slideHighlightText}>{currentSlide.highlight}</Text>
                  </View>
                </LinearGradient>

                <View style={styles.slideBody}>
                  <Text style={[styles.slideTitle, { color: palette.ink }]}>
                    {currentSlide.title}
                  </Text>
                  <Text style={[styles.slideSummary, { color: palette.inkSecondary }]}>
                    {currentSlide.summary}
                  </Text>

                  {step === SCREEN_SLIDES.length - 1 && (
                    <View
                      style={[
                        styles.demoNoteBox,
                        {
                          backgroundColor: palette.blueSoft,
                          borderColor: palette.borderSoft,
                        },
                      ]}
                    >
                      <Ionicons
                        name="information-circle-outline"
                        size={17}
                        color={palette.blue}
                        style={{ marginTop: 1 }}
                      />
                      <Text style={[styles.demoNoteText, { color: palette.inkSecondary }]}>
                        Uygulama keşfetmen için örnek demo verileriyle açılır. İstediğin zaman{' '}
                        <Text style={{ fontFamily: FONTS.bodyBold, color: palette.rose }}>
                          Profil › Demo Verilerini Sil
                        </Text>{' '}
                        butonundan temizleyip sıfırdan başlayabilirsin.
                      </Text>
                    </View>
                  )}

                  {/* 4 Screen Progress Dots */}
                  <View style={styles.dotsRow}>
                    {SCREEN_SLIDES.map((s, idx) => {
                      const active = idx === step;
                      return (
                        <Pressable
                          key={s.id}
                          onPress={() => setStep(idx)}
                          hitSlop={6}
                          style={[
                            styles.dot,
                            {
                              width: active ? 24 : 8,
                              backgroundColor: active
                                ? palette.blue
                                : isDark
                                ? '#243554'
                                : '#CBD5E1',
                            },
                          ]}
                        />
                      );
                    })}
                  </View>
                </View>
              </Animated.View>

              {/* Bottom Navigation Buttons */}
              <View style={styles.footerRow}>
                {(step > 0 || isFirstLaunch) ? (
                  <Pressable
                    onPress={handleBack}
                    style={({ pressed }) => [
                      styles.secondaryBtn,
                      {
                        backgroundColor: palette.surface,
                        borderColor: palette.border,
                      },
                      pressed && styles.pressed,
                    ]}
                  >
                    <Ionicons name="chevron-back" size={17} color={palette.inkSecondary} />
                    <Text style={[styles.secondaryBtnText, { color: palette.inkSecondary }]}>
                      Geri
                    </Text>
                  </Pressable>
                ) : (
                  <View style={{ width: 92 }} />
                )}

                <Pressable
                  onPress={handleNext}
                  style={({ pressed }) => [
                    styles.nextBtn,
                    { backgroundColor: palette.blue },
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.primaryBtnText}>
                    {step === SCREEN_SLIDES.length - 1
                      ? isFirstLaunch
                        ? 'Başla'
                        : 'Tamam'
                      : 'İleri'}
                  </Text>
                  <Ionicons
                    name={
                      step === SCREEN_SLIDES.length - 1 ? 'checkmark' : 'chevron-forward'
                    }
                    size={17}
                    color="#FFFFFF"
                  />
                </Pressable>
              </View>
            </View>
          )
        )}
      </ScrollView>
    </LinearGradient>
  );
}

export const OnboardingGuide = React.memo(function OnboardingGuide({
  visible,
  mode,
  initialName,
  onComplete,
  onClose,
}: OnboardingGuideProps) {
  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {
        if (mode === 'guide' && onClose) onClose();
      }}
    >
      <OnboardingGuideContent
        mode={mode}
        initialName={initialName}
        onComplete={onComplete}
        onClose={onClose}
      />
    </Modal>
  );
});

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  inner: {
    flex: 1,
    paddingHorizontal: 20,
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandMark: {
    width: 32,
    height: 32,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandName: {
    fontSize: 16,
    fontFamily: FONTS.pageTitle,
    letterSpacing: -0.3,
  },
  skipBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 99,
  },
  skipText: {
    fontSize: 12.5,
    fontFamily: FONTS.bodyBold,
  },
  centerStage: {
    flex: 1,
    justifyContent: 'center',
    gap: 18,
  },
  welcomeCard: {
    borderRadius: 30,
    borderWidth: 1,
    overflow: 'hidden',
  },
  welcomeHero: {
    paddingHorizontal: 22,
    paddingVertical: 28,
    alignItems: 'center',
    gap: 10,
  },
  welcomeHeroIcon: {
    width: 62,
    height: 62,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.20)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  welcomeHeroTitle: {
    fontSize: 24,
    fontFamily: FONTS.pageTitle,
    letterSpacing: -0.5,
    color: '#FFFFFF',
    textAlign: 'center',
  },
  welcomeHeroSub: {
    fontSize: 13,
    fontFamily: FONTS.bodyMedium,
    color: '#E0F2FE',
    textAlign: 'center',
    lineHeight: 19,
  },
  nameBody: {
    padding: 20,
    gap: 10,
  },
  namePromptTitle: {
    fontSize: 16,
    fontFamily: FONTS.displaySemiBold,
  },
  namePromptHint: {
    fontSize: 12.5,
    fontFamily: FONTS.bodyRegular,
    marginTop: -4,
  },
  nameInput: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 15,
    fontFamily: FONTS.bodySemiBold,
    marginTop: 4,
  },
  primaryBtn: {
    marginTop: 4,
    borderRadius: 18,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontFamily: FONTS.bodyBold,
  },
  slideCard: {
    borderRadius: 30,
    borderWidth: 1,
    overflow: 'hidden',
  },
  slideVisual: {
    paddingHorizontal: 20,
    paddingVertical: 28,
    alignItems: 'center',
    gap: 16,
  },
  slideBadgePill: {
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 99,
  },
  slideBadgeText: {
    color: '#E0F2FE',
    fontSize: 11,
    fontFamily: FONTS.bodyBold,
    letterSpacing: 0.7,
  },
  slideIconOrb: {
    width: 78,
    height: 78,
    borderRadius: 28,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  slideHighlightPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(15, 23, 42, 0.22)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 99,
  },
  slideHighlightText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontFamily: FONTS.bodySemiBold,
  },
  slideBody: {
    padding: 22,
    gap: 10,
    alignItems: 'center',
  },
  slideTitle: {
    fontSize: 21,
    fontFamily: FONTS.displayBold,
    textAlign: 'center',
  },
  slideSummary: {
    fontSize: 14,
    fontFamily: FONTS.bodyRegular,
    lineHeight: 21,
    textAlign: 'center',
  },
  demoNoteBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 4,
    width: '100%',
  },
  demoNoteText: {
    flex: 1,
    fontSize: 12,
    fontFamily: FONTS.bodyMedium,
    lineHeight: 17.5,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    marginTop: 10,
  },
  dot: {
    height: 8,
    borderRadius: 99,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 18,
    borderWidth: 1,
    minWidth: 96,
  },
  secondaryBtnText: {
    fontSize: 14,
    fontFamily: FONTS.bodyBold,
  },
  nextBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 14,
    borderRadius: 18,
  },
  pressed: {
    opacity: 0.82,
  },
});
