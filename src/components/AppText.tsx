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

const IS_ANDROID = Platform.OS === 'android';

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

// WeakMap cache for single StyleSheet objects so repeated renders skip StyleSheet.flatten & cloning
const singleStyleCache = new WeakMap<object, TextStyle>();

function normalizeTextStyle(style: TextProps['style']): TextStyle {
  if (!style) {
    return IS_ANDROID ? DEFAULT_ANDROID_STYLE : DEFAULT_IOS_STYLE;
  }

  // Fast path: single plain object style (most common for static styles)
  if (!Array.isArray(style) && typeof style === 'object') {
    const cached = singleStyleCache.get(style);
    if (cached) return cached;
    const built = buildNormalized(style as TextStyle);
    singleStyleCache.set(style, built);
    return built;
  }

  // Fast path: 2-element array [styles.x, { color: palette.ink }] — avoids full recursive flatten
  if (
    Array.isArray(style) &&
    style.length === 2 &&
    style[0] &&
    typeof style[0] === 'object' &&
    !Array.isArray(style[0]) &&
    style[1] &&
    typeof style[1] === 'object' &&
    !Array.isArray(style[1])
  ) {
    const base = style[0] as TextStyle;
    const override = style[1] as TextStyle;
    const family =
      override.fontFamily ??
      base.fontFamily ??
      resolveDmSansFamily(override.fontWeight ?? base.fontWeight);
    if (IS_ANDROID) {
      return {
        ...base,
        ...override,
        fontFamily: family,
        fontWeight: undefined,
        includeFontPadding: override.includeFontPadding ?? base.includeFontPadding ?? false,
      };
    }
    return {
      ...base,
      ...override,
      fontFamily: family,
      fontWeight: family.startsWith('DMSans_') ? undefined : (override.fontWeight ?? base.fontWeight),
    };
  }

  const flat = StyleSheet.flatten(style) as TextStyle | undefined;
  return flat ? buildNormalized(flat) : IS_ANDROID ? DEFAULT_ANDROID_STYLE : DEFAULT_IOS_STYLE;
}

function buildNormalized(flat: TextStyle): TextStyle {
  const resolvedFamily = flat.fontFamily ?? resolveDmSansFamily(flat.fontWeight);
  if (IS_ANDROID) {
    return {
      ...flat,
      fontFamily: resolvedFamily,
      fontWeight: undefined,
      includeFontPadding: flat.includeFontPadding ?? false,
    };
  }
  return {
    ...flat,
    fontFamily: resolvedFamily,
    fontWeight: resolvedFamily.startsWith('DMSans_') ? undefined : flat.fontWeight,
  };
}

const DEFAULT_ANDROID_STYLE: TextStyle = {
  fontFamily: FONTS.bodyRegular,
  includeFontPadding: false,
};

const DEFAULT_IOS_STYLE: TextStyle = {
  fontFamily: FONTS.bodyRegular,
};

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
 * 1. WeakMap-cached style normalization mapping every weight onto bundled DM Sans .ttf variants
 *    while stripping Android synthetic fontWeight (prevents double-bold width overflow).
 * 2. Applies textBreakStrategy="simple" & includeFontPadding={false} to stabilize Fabric bounds.
 * 3. Adds a non-visual measurement buffer on Android so custom DM Sans strings never clip.
 */
function AppTextInner({
  style,
  children,
  textBreakStrategy,
  maxFontSizeMultiplier,
  rawAndroidText,
  ...rest
}: AppTextProps) {
  const normalizedStyle = normalizeTextStyle(style);
  const finalChildren =
    IS_ANDROID && !rawAndroidText
      ? padAndroidChildren(children, normalizedStyle.textAlign)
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
