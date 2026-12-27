import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { AppText as Text } from '@/components/AppText';
import { SoftSheetModal } from '@/components/SoftSheetModal';
import { FAQ_ITEMS, type FaqCategory, type FaqItem } from '@/data/faq';
import { useTheme } from '@/store/AppContext';
import { FONTS } from '@/theme/typography';

export { FAQ_ITEMS, type FaqCategory, type FaqItem };

const FAQ_CAT_OPTIONS: { id: FaqCategory; label: string }[] = [
  { id: 'all', label: 'Tümü' },
  { id: 'zincir', label: 'Zincir' },
  { id: 'cuzdan', label: 'Cüzdan' },
  { id: 'takvim', label: 'Takvim' },
  { id: 'bildirim', label: 'Bildirim & Veri' },
];

interface FaqModalProps {
  visible: boolean;
  initialOpenId?: string | null;
  onClose: () => void;
}

const FaqModalContent = React.memo(function FaqModalContent({
  initialOpenId,
  onClose,
}: {
  initialOpenId?: string | null;
  onClose: () => void;
}) {
  const { palette } = useTheme();
  const [cat, setCat] = useState<FaqCategory>('all');
  const [openId, setOpenId] = useState<string | null>(
    initialOpenId ?? FAQ_ITEMS[0].id
  );

  useEffect(() => {
    if (initialOpenId) {
      setCat('all');
      setOpenId(initialOpenId);
    }
  }, [initialOpenId]);

  const visibleItems = useMemo(
    () => (cat === 'all' ? FAQ_ITEMS : FAQ_ITEMS.filter((i) => i.category === cat)),
    [cat]
  );

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: palette.ink }]}>
            Sıkça Sorulan Sorular
          </Text>
          <Text style={[styles.subtitle, { color: palette.muted }]}>
            MeTracker’da yapabileceğin her şey ve ipuçları ({FAQ_ITEMS.length} konu)
          </Text>
        </View>
        <Pressable
          onPress={onClose}
          style={[styles.closeBtn, { backgroundColor: palette.surfaceSoft }]}
        >
          <Ionicons name="close" size={18} color={palette.muted} />
        </Pressable>
      </View>

      <ScrollView
        horizontal
        nestedScrollEnabled
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.catRow}
      >
        {FAQ_CAT_OPTIONS.map((opt) => {
          const active = cat === opt.id;
          return (
            <Pressable
              key={opt.id}
              onPress={() => setCat(opt.id)}
              style={[
                styles.catPill,
                {
                  backgroundColor: active ? palette.blue : palette.surfaceSoft,
                  borderColor: active ? palette.blue : palette.borderSoft,
                },
              ]}
            >
              <Text
                style={[
                  styles.catPillText,
                  { color: active ? '#FFFFFF' : palette.inkSecondary },
                ]}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={{ gap: 8 }}>
        {visibleItems.map((item) => {
          const isOpen = openId === item.id;
          return (
            <Pressable
              key={item.id}
              onPress={() => setOpenId((prev) => (prev === item.id ? null : item.id))}
              style={[
                styles.faqCard,
                {
                  backgroundColor: palette.surfaceTint,
                  borderColor: isOpen ? palette.blue : palette.borderSoft,
                },
              ]}
            >
              <View style={styles.faqHead}>
                <Text style={[styles.faqQ, { color: palette.ink }]}>
                  {item.question}
                </Text>
                <Ionicons
                  name={isOpen ? 'chevron-up' : 'chevron-down'}
                  size={16}
                  color={isOpen ? palette.blue : palette.muted}
                />
              </View>
              {isOpen && (
                <Text style={[styles.faqA, { color: palette.inkSecondary }]}>
                  {item.answer}
                </Text>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
});

export const FaqModal = React.memo(function FaqModal({
  visible,
  initialOpenId,
  onClose,
}: FaqModalProps) {
  return (
    <SoftSheetModal visible={visible} onClose={onClose} deferHeavyContent>
      <FaqModalContent initialOpenId={initialOpenId} onClose={onClose} />
    </SoftSheetModal>
  );
});

const styles = StyleSheet.create({
  root: {
    paddingBottom: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
  },
  title: {
    fontSize: 17.5,
    fontFamily: FONTS.pageTitle,
    letterSpacing: -0.2,
  },
  subtitle: {
    fontSize: 11.5,
    fontFamily: FONTS.bodyRegular,
    marginTop: 2,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catRow: {
    gap: 7,
    paddingBottom: 12,
  },
  catPill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 99,
    borderWidth: 1,
  },
  catPillText: {
    fontSize: 12,
    fontFamily: FONTS.bodyMedium,
  },
  faqCard: {
    borderWidth: 1,
    borderRadius: 15,
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 7,
  },
  faqHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  faqQ: {
    flex: 1,
    fontSize: 13.5,
    fontFamily: FONTS.bodyBold,
    lineHeight: 19,
  },
  faqA: {
    fontSize: 12.5,
    fontFamily: FONTS.bodyRegular,
    lineHeight: 18.5,
  },
});
