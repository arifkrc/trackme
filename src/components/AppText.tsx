import React from 'react';
import {
  Platform,
  StyleSheet,
  Text as RNText,
  type TextProps,
  type TextStyle,
} from 'react-native';

import { FONTS } from '@/theme/typography';

export interface AppTextProps extends TextProps {
  /** Skip Android trailing-space measurement buffer for exact 1-char slots (e.g. time digits) */
  rawAndroidText?: boolean;
}

function resolveDmSansFamily(weight?: TextStyle['fontWeight']): string {
  switch (weight) {
    case '800':
    case '900':
      return FONTS.pageTitleHeavy;
    case '700':
    case 'bold':
      return FONTS.bodyBold;
    case '600':
      return FONTS.bodySemiBold;
    case '500':
      return FONTS.bodyMedium;
    default:
      return FONTS.bodyRegular;
  }
}

function padAndroidChildren(
  children: React.ReactNode,
  textAlign?: TextStyle['textAlign']
): React.ReactNode {
  if (typeof children === 'string') {
    if (children.length <= 1 || /\s$/.test(children)) return children;
    if (textAlign === 'right') return ` ${children}`;
    if (textAlign === 'center') return ` ${children} `;
    return `${children} `;
  }
  if (typeof children === 'number') {
    const s = String(children);
    if (s.length <= 1) return children;
    if (textAlign === 'right') return ` ${s}`;
    if (textAlign === 'center') return ` ${s} `;
    return `${s} `;
  }
  if (Array.isArray(children) && children.length > 0) {
    // Only pad flat primitive arrays (e.g. `${done}/${total}`, `{streak} gün`), never nested Text elements
    const allPrimitive = children.every(
      (c) => typeof c === 'string' || typeof c === 'number' || c == null || typeof c === 'boolean'
    );
    if (!allPrimitive) return children;
    const joined = children
      .filter((c) => c != null && typeof c !== 'boolean')
      .map(String)
      .join('');
    if (joined.length <= 1 || /\s$/.test(joined)) return children;
    if (textAlign === 'right') return ` ${joined}`;
    return textAlign === 'center' ? ` ${joined} ` : `${joined} `;
  }
  return children;
}

/**
 * Android-safe unified Text component for MeTracker:
 * 1. Maps every weight cleanly onto bundled DM Sans .ttf variants and strips Android synthetic
 *    fontWeight (prevents double-bold width overflow).
 * 2. Applies textBreakStrategy="simple" & includeFontPadding={false} to stabilize Fabric bounds.
 * 3. Adds a non-visual measurement buffer on Android so custom DM Sans strings never clip their
 *    last character or word ("Skor" -> "Sko", "Hedefler" -> "Hedefle").
 */
function AppTextInner({
  style,
  children,
  textBreakStrategy,
  maxFontSizeMultiplier,
  rawAndroidText,
  ...rest
}: AppTextProps) {
  const flat = StyleSheet.flatten(style) as TextStyle | undefined;
  const resolvedFamily = flat?.fontFamily ?? resolveDmSansFamily(flat?.fontWeight);

  const normalizedStyle: TextStyle =
    Platform.OS === 'android'
      ? {
          ...flat,
          fontFamily: resolvedFamily,
          // Never combine synthetic fontWeight with a specific DM Sans .ttf file on Android
          fontWeight: undefined,
          includeFontPadding: flat?.includeFontPadding ?? false,
        }
      : {
          ...flat,
          fontFamily: resolvedFamily,
          // Also strip fontWeight when explicit DM Sans weight file is active for cross-platform parity
          fontWeight: resolvedFamily.startsWith('DMSans_') ? undefined : flat?.fontWeight,
        };

  const finalChildren =
    Platform.OS === 'android' && !rawAndroidText
      ? padAndroidChildren(children, flat?.textAlign)
      : children;

  return (
    <RNText
      {...rest}
      textBreakStrategy={textBreakStrategy ?? 'simple'}
      maxFontSizeMultiplier={maxFontSizeMultiplier ?? 1.15}
      style={normalizedStyle}
    >
      {finalChildren}
    </RNText>
  );
}

export const AppText = React.memo(AppTextInner);
