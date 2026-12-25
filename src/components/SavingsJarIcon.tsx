import React, { useId } from 'react';
import Svg, {
  ClipPath,
  Defs,
  LinearGradient as SvgGradient,
  Path,
  Rect,
  Stop,
} from 'react-native-svg';

interface SavingsJarIconProps {
  /** 0..1 fill ratio inside the piggy-bank / savings jar */
  progress: number;
  size?: number;
  fillColor: string;
  fillColorLight: string;
  strokeColor: string;
  emptyBgColor: string;
}

/**
 * Custom liquid-filling Kumbara (Savings Jar) SVG:
 * Rises smoothly from bottom to top as the user approaches 100% of their savings goal.
 */
export const SavingsJarIcon = React.memo(function SavingsJarIcon({
  progress,
  size = 48,
  fillColor,
  fillColorLight,
  strokeColor,
  emptyBgColor,
}: SavingsJarIconProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const clipId = `jar_clip_${uid}`;
  const gradId = `jar_grad_${uid}`;

  const clamped = Math.max(0, Math.min(1, progress));
  // Jar body spans y = 17..56 (height = 39)
  const bodyTop = 17;
  const bodyBottom = 56;
  const bodyHeight = bodyBottom - bodyTop;
  const fillHeight = clamped * bodyHeight;
  const fillY = bodyBottom - fillHeight;
  const waveY = Math.max(bodyTop + 1, fillY);

  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Defs>
        <ClipPath id={clipId}>
          {/* Smooth rounded jar / piggy-bank interior */}
          <Path d="M21 17 H43 C49.5 17 54 22.5 54 29.5 V43 C54 50.5 48.5 56 41 56 H23 C15.5 56 10 50.5 10 43 V29.5 C10 22.5 14.5 17 21 17 Z" />
        </ClipPath>
        <SvgGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={fillColorLight} stopOpacity="0.95" />
          <Stop offset="1" stopColor={fillColor} stopOpacity="1" />
        </SvgGradient>
      </Defs>

      {/* Jar Lid / Coin Slot Top */}
      <Rect
        x="21"
        y="9"
        width="22"
        height="6.5"
        rx="3.25"
        fill={emptyBgColor}
        stroke={strokeColor}
        strokeWidth="2.2"
      />
      {/* Subtle coin slot line */}
      <Rect x="27.5" y="11.4" width="9" height="1.8" rx="0.9" fill={strokeColor} opacity={0.75} />

      {/* Empty Jar Background */}
      <Path
        d="M21 17 H43 C49.5 17 54 22.5 54 29.5 V43 C54 50.5 48.5 56 41 56 H23 C15.5 56 10 50.5 10 43 V29.5 C10 22.5 14.5 17 21 17 Z"
        fill={emptyBgColor}
      />

      {/* Clipped Liquid Fill Inside Kumbara */}
      {clamped > 0 && (
        <Path
          clipPath={`url(#${clipId})`}
          d={`M 8 ${waveY.toFixed(1)} Q 20 ${(waveY - 2.6).toFixed(1)} 32 ${waveY.toFixed(
            1
          )} T 56 ${waveY.toFixed(1)} L 56 58 L 8 58 Z`}
          fill={`url(#${gradId})`}
        />
      )}

      {/* Glass Shine Highlight on Left Side */}
      <Path
        d="M16 25 C15 29 15 38 16.5 44"
        stroke="#FFFFFF"
        strokeWidth="2.4"
        strokeLinecap="round"
        opacity={0.45}
      />

      {/* Crisp Outer Jar Outline */}
      <Path
        d="M21 17 H43 C49.5 17 54 22.5 54 29.5 V43 C54 50.5 48.5 56 41 56 H23 C15.5 56 10 50.5 10 43 V29.5 C10 22.5 14.5 17 21 17 Z"
        fill="none"
        stroke={strokeColor}
        strokeWidth="2.4"
      />
    </Svg>
  );
});
