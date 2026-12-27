import React, { useCallback, useMemo, useRef } from 'react';
import {
  type GestureResponderEvent,
  type LayoutChangeEvent,
  Pressable,
  StyleSheet,
} from 'react-native';
import Svg, {
  Circle,
  Defs,
  G,
  Line,
  Path,
  RadialGradient,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';

import { useTheme } from '@/store/AppContext';
import type { ThemePalette } from '@/theme/colors';
import { FONTS } from '@/theme/typography';
import type { HabitItem } from '@/types/app';
import { getCompletionRatio } from '@/utils/chainStats';
import { addDays, DAYS_SHORT_TR, getTodayDate, toDateKey } from '@/utils/dates';

export type ChainViewMode = 'weekly' | 'monthly' | 'yearly';

interface SpiralChainViewProps {
  mode: ChainViewMode;
  anchorDate: Date;
  completions: Record<string, string[]>;
  habits: HabitItem[];
  selectedDateKey: string;
  todayKey?: string;
  installedAt?: string;
  freezeDates?: string[];
  score: number;
  centerLabel: string;
  onSelectDateKey: (dateKey: string) => void;
}

interface GeoPoint {
  x: number;
  y: number;
  deg: number;
  breakOffsetX: number;
  breakOffsetY: number;
}

interface CachedSpiralGeo {
  prevGhost: GeoPoint;
  points: GeoPoint[];
  nextGhost: GeoPoint;
  linkW: number;
  linkH: number;
  strokeW: number;
  pinW: number;
  pinH: number;
}

interface ChainNode {
  id: string;
  dateKey: string;
  weekStartKey?: string;
  weekEndKey?: string;
  x: number;
  y: number;
  deg: number;
  label?: string;
  ratio: number;
  isFuture: boolean;
  isToday: boolean;
  isDone: boolean;
  isFrozen?: boolean;
  isMissed: boolean;
  isGhostEdge?: boolean;
  breakOffsetX: number;
  breakOffsetY: number;
}

const CX = 170;

function archY(x: number): number {
  const t = Math.max(0, Math.min(1, x / 340));
  return 110 - 48 * Math.pow(Math.sin(Math.PI * t), 1.6);
}

function archDeg(x: number): number {
  const eps = 1.5;
  const dy = archY(x + eps) - archY(x - eps);
  return (Math.atan2(dy, eps * 2) * 180) / Math.PI;
}

const WEEKLY_XS = [36, 80, 124, 170, 216, 260, 304];
const WEEKLY_GEO: GeoPoint[] = WEEKLY_XS.map((x) => ({
  x,
  y: archY(x),
  deg: archDeg(x),
  breakOffsetX: 0,
  breakOffsetY: 3,
}));

// Module-level spiral geometry cache — trig integration runs ONCE EVER per month length / year!
const spiralGeoCache = new Map<string, CachedSpiralGeo>();

function getCachedSpiralGeometry(
  kind: 'monthly' | 'yearly',
  count: number
): CachedSpiralGeo {
  const cacheKey = `${kind}_${count}`;
  const existing = spiralGeoCache.get(cacheKey);
  if (existing) return existing;

  const isMonthly = kind === 'monthly';
  const turns = isMonthly ? 1.48 : 2.35;
  const rStart = isMonthly ? 76 : 66;
  const rEnd = isMonthly ? 144 : 150;
  const samples = isMonthly ? 420 : 520;
  const breakDroop = isMonthly ? 2.1 : 1.6;
  const thetaMax = turns * Math.PI * 2;
  const b = (rEnd - rStart) / thetaMax;

  const thetas = new Float64Array(samples + 1);
  const arcLens = new Float64Array(samples + 1);
  let acc = 0;
  for (let i = 0; i <= samples; i += 1) {
    const t = (i / samples) * thetaMax;
    thetas[i] = t;
    if (i > 0) {
      const tMid = (t + thetas[i - 1]) / 2;
      const rMid = rStart + b * tMid;
      acc += Math.sqrt(rMid * rMid + b * b) * (t - thetas[i - 1]);
    }
    arcLens[i] = acc;
  }

  const totalLen = arcLens[samples];
  const step = totalLen / Math.max(1, count - 1);

  const prevTheta = -step / rStart;
  const prevAngle = prevTheta - Math.PI / 2;
  const prevR = rStart + b * prevTheta;
  const prevDx = b * Math.cos(prevAngle) - prevR * Math.sin(prevAngle);
  const prevDy = b * Math.sin(prevAngle) + prevR * Math.cos(prevAngle);
  const prevGhost: GeoPoint = {
    x: CX + prevR * Math.cos(prevAngle),
    y: 170 + prevR * Math.sin(prevAngle),
    deg: (Math.atan2(prevDy, prevDx) * 180) / Math.PI,
    breakOffsetX: 0,
    breakOffsetY: 0,
  };

  const points: GeoPoint[] = [];
  let sIdx = 0;
  for (let i = 0; i < count; i += 1) {
    const targetS = (i / Math.max(1, count - 1)) * totalLen;
    while (sIdx < samples && arcLens[sIdx] < targetS) sIdx += 1;
    const theta = thetas[sIdx];
    const angle = theta - Math.PI / 2;
    const r = rStart + b * theta;
    const dx = b * Math.cos(angle) - r * Math.sin(angle);
    const dy = b * Math.sin(angle) + r * Math.cos(angle);
    points.push({
      x: CX + r * Math.cos(angle),
      y: 170 + r * Math.sin(angle),
      deg: (Math.atan2(dy, dx) * 180) / Math.PI,
      breakOffsetX: Math.cos(angle) * breakDroop,
      breakOffsetY: Math.sin(angle) * breakDroop,
    });
  }

  const endAngle = thetaMax - Math.PI / 2;
  const endX = CX + rEnd * Math.cos(endAngle);
  const endY = 170 + rEnd * Math.sin(endAngle);
  const endDx = b * Math.cos(endAngle) - rEnd * Math.sin(endAngle);
  const endDy = b * Math.sin(endAngle) + rEnd * Math.cos(endAngle);
  const endNorm = Math.hypot(endDx, endDy) || 1;
  const nextGhost: GeoPoint = {
    x: endX + (endDx / endNorm) * step,
    y: endY + (endDy / endNorm) * step,
    deg: (Math.atan2(endDy, endDx) * 180) / Math.PI,
    breakOffsetX: 0,
    breakOffsetY: 0,
  };

  const strokeW = isMonthly ? 3.4 : 3.0;
  const geo: CachedSpiralGeo = {
    prevGhost,
    points,
    nextGhost,
    linkW: isMonthly
      ? Math.min(33, Math.max(20, step - strokeW - 2.0))
      : Math.min(28, Math.max(18, step - strokeW - 2.0)),
    linkH: isMonthly ? 17.5 : 14.5,
    strokeW,
    pinW: isMonthly ? 12.5 : 10.8,
    pinH: isMonthly ? 5.2 : 4.4,
  };

  spiralGeoCache.set(cacheKey, geo);
  return geo;
}

function buildSnappedLinkPaths(w: number, h: number): { left: string; right: string } {
  const hw = w / 2;
  const r = h / 2;
  const straightX = Math.max(0.5, hw - r);
  const gapTop = Math.min(3.2, hw * 0.22);
  const gapBot = Math.min(4.8, hw * 0.34);

  const left = [
    `M ${(-gapTop).toFixed(1)} ${(-r).toFixed(1)}`,
    `L ${(-straightX).toFixed(1)} ${(-r).toFixed(1)}`,
    `A ${r.toFixed(1)} ${r.toFixed(1)} 0 0 0 ${(-straightX).toFixed(1)} ${r.toFixed(1)}`,
    `L ${(-gapBot).toFixed(1)} ${r.toFixed(1)}`,
  ].join(' ');

  const right = [
    `M ${gapBot.toFixed(1)} ${(-r).toFixed(1)}`,
    `L ${straightX.toFixed(1)} ${(-r).toFixed(1)}`,
    `A ${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${straightX.toFixed(1)} ${r.toFixed(1)}`,
    `L ${gapTop.toFixed(1)} ${r.toFixed(1)}`,
  ].join(' ');

  return { left, right };
}

// Module-level node computation cache keyed by completions + habits identity
// so switching Weekly <-> Monthly <-> Yearly never recomputes 364-day loops!
const chainNodesCache = new WeakMap<
  Record<string, string[]>,
  WeakMap<HabitItem[], Map<string, ChainNode[]>>
>();

function getCachedNodesMap(
  completions: Record<string, string[]>,
  habits: HabitItem[]
): Map<string, ChainNode[]> {
  let byHabits = chainNodesCache.get(completions);
  if (!byHabits) {
    byHabits = new WeakMap();
    chainNodesCache.set(completions, byHabits);
  }
  let byPeriod = byHabits.get(habits);
  if (!byPeriod) {
    byPeriod = new Map();
    byHabits.set(habits, byPeriod);
  }
  return byPeriod;
}

interface ChainStaticLayerProps {
  mode: ChainViewMode;
  cy: number;
  nodes: ChainNode[];
  linkW: number;
  linkH: number;
  strokeW: number;
  pinW: number;
  pinH: number;
  snappedTemplate: { left: string; right: string };
  palette: ThemePalette;
}

/**
 * Memoized static SVG chain layer:
 * Independent of `selectedDateKey` and `score`, so tapping any day on the chain or
 * updating the medallion score skips re-rendering all 9–54 links & bridge pins (0 closures!).
 */
const ChainStaticLayer = React.memo(function ChainStaticLayer({
  mode,
  cy,
  nodes,
  linkW,
  linkH,
  strokeW,
  pinW,
  pinH,
  snappedTemplate,
  palette,
}: ChainStaticLayerProps) {
  const isDark = palette.mode === 'dark';
  const isWeekly = mode === 'weekly';
  const isMonthly = mode === 'monthly';
  const splitShift = isWeekly ? 1.8 : isMonthly ? 1.45 : 1.2;
  const sparkY = Number((linkH * 0.24).toFixed(1));
  const sparkX = Number((linkH * 0.068).toFixed(1));
  const sparkPath = `M ${-sparkX} ${-sparkY} L ${(sparkX * 0.8).toFixed(1)} -0.3 L ${(-sparkX * 0.7).toFixed(1)} ${(sparkY * 0.28).toFixed(1)} L ${(sparkX * 1.05).toFixed(1)} ${sparkY}`;

  return (
    <>
      <Defs>
        <RadialGradient id="centerGlow" cx="50%" cy="50%" r="50%">
          <Stop offset="0%" stopColor={palette.spiralCenterGlow} stopOpacity="1" />
          <Stop offset="100%" stopColor={palette.surface} stopOpacity="0" />
        </RadialGradient>
      </Defs>

      {/* Center Medallion */}
      <Circle cx={CX} cy={cy} r={isWeekly ? 52 : isMonthly ? 51 : 49} fill="url(#centerGlow)" />
      <Circle
        cx={CX}
        cy={cy}
        r={isWeekly ? 46 : isMonthly ? 48 : 45}
        fill="none"
        stroke={palette.border}
        strokeWidth={1}
        opacity={0.75}
      />

      {/* Layer 1: Sculpted Chain Links — keyed by stable slot index to reuse native RNSVG views! */}
      {nodes.map((item, idx) => {
        const isPartial = !item.isFuture && !item.isDone && item.ratio > 0;

        let strokeColor: string = palette.spiralFutureStroke;
        let fillColor: string = palette.spiralFutureFill;

        if (!item.isFuture) {
          if (item.isDone) {
            strokeColor = palette.emerald;
            fillColor = palette.emeraldSoft;
          } else if (item.isFrozen) {
            strokeColor = '#06B6D4';
            fillColor = isDark ? 'rgba(6, 182, 212, 0.22)' : 'rgba(6, 182, 212, 0.14)';
          } else if (isPartial) {
            strokeColor = palette.blue;
            fillColor = palette.blueSoft;
          } else if (item.isMissed) {
            strokeColor = palette.rose;
            fillColor = palette.roseSoft;
          } else {
            strokeColor = palette.blue;
            fillColor = 'transparent';
          }
        }

        const ghostOpacity = item.isGhostEdge ? 0.34 : 1;
        const renderX = item.x + (item.isMissed ? item.breakOffsetX : 0);
        const renderY = item.y + (item.isMissed ? item.breakOffsetY : 0);

        return (
          <G key={`link_${mode}_${idx}`} opacity={ghostOpacity}>
            {item.isToday && (
              <Circle
                cx={item.x}
                cy={item.y}
                r={isWeekly ? 22 : isMonthly ? 17 : 14.5}
                fill={isDark ? 'rgba(56, 152, 255, 0.17)' : 'rgba(0, 122, 255, 0.13)'}
              />
            )}

            <G
              transform={`translate(${renderX.toFixed(1)}, ${renderY.toFixed(1)}) rotate(${item.deg.toFixed(1)})`}
            >
              {item.isMissed ? (
                <>
                  <Circle
                    cx={0}
                    cy={0}
                    r={linkH * 0.66}
                    fill={palette.roseSoft}
                    opacity={0.78}
                  />
                  <G transform={`translate(${(-splitShift).toFixed(1)}, 1) rotate(-11)`}>
                    <Path
                      d={snappedTemplate.left}
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth={strokeW}
                      strokeLinecap="round"
                    />
                  </G>
                  <G transform={`translate(${splitShift.toFixed(1)}, 1) rotate(11)`}>
                    <Path
                      d={snappedTemplate.right}
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth={strokeW}
                      strokeLinecap="round"
                    />
                  </G>
                  <Path
                    d={sparkPath}
                    fill="none"
                    stroke={palette.rose}
                    strokeWidth={isWeekly ? 1.6 : isMonthly ? 1.35 : 1.2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={0.85}
                  />
                </>
              ) : (
                <>
                  <Rect
                    x={-linkW / 2}
                    y={-linkH / 2}
                    width={linkW}
                    height={linkH}
                    rx={linkH / 2}
                    fill={fillColor}
                    stroke={strokeColor}
                    strokeWidth={strokeW}
                  />
                  {(item.isDone || isPartial) && (
                    <Line
                      x1={-linkW * 0.28}
                      y1={-linkH * 0.24}
                      x2={linkW * 0.28}
                      y2={-linkH * 0.24}
                      stroke="#FFFFFF"
                      strokeWidth={isWeekly ? 1.5 : isMonthly ? 1.3 : 1.15}
                      strokeLinecap="round"
                      opacity={isDark ? 0.42 : 0.65}
                    />
                  )}
                </>
              )}
            </G>
          </G>
        );
      })}

      {/* Layer 2: Continuous Interlocking Bridge Pins across all 3 modes */}
      {nodes.map((item, idx) => {
        if (idx === 0) return null;
        const prev = nodes[idx - 1];
        const bothDone = item.isDone && prev.isDone;
        const eitherMissed = item.isMissed || prev.isMissed;

        if (eitherMissed && !bothDone) return null;

        const bothActive =
          !item.isFuture &&
          !prev.isFuture &&
          (item.isDone || item.ratio > 0) &&
          (prev.isDone || prev.ratio > 0);
        const mx = (prev.x + item.x) / 2;
        const my = (prev.y + item.y) / 2;
        const pinDeg = (Math.atan2(item.y - prev.y, item.x - prev.x) * 180) / Math.PI;
        const isEdgeBridge = Boolean(item.isGhostEdge || prev.isGhostEdge);
        const pinFill = bothDone
          ? palette.emerald
          : bothActive
          ? palette.blue
          : palette.spiralFutureStroke;

        return (
          <G
            key={`pin_${mode}_${idx}`}
            opacity={isEdgeBridge ? 0.42 : 1}
            transform={`translate(${mx.toFixed(1)}, ${my.toFixed(1)}) rotate(${pinDeg.toFixed(1)})`}
          >
            <Rect
              x={-pinW / 2}
              y={-pinH / 2}
              width={pinW}
              height={pinH}
              rx={pinH / 2}
              fill={pinFill}
              stroke={palette.surface}
              strokeWidth={isWeekly ? 1.2 : 1.05}
            />
            {(bothDone || bothActive) && (
              <Line
                x1={-pinW * 0.24}
                y1={-pinH * 0.16}
                x2={pinW * 0.24}
                y2={-pinH * 0.16}
                stroke="#FFFFFF"
                strokeWidth={isWeekly ? 1 : 0.85}
                strokeLinecap="round"
                opacity={isDark ? 0.45 : 0.65}
              />
            )}
          </G>
        );
      })}
    </>
  );
});

function SpiralChainViewInner({
  mode,
  anchorDate,
  completions,
  habits,
  selectedDateKey,
  todayKey: todayKeyProp,
  installedAt,
  freezeDates,
  score,
  centerLabel,
  onSelectDateKey,
}: SpiralChainViewProps) {
  const { palette } = useTheme();
  const isDark = palette.mode === 'dark';
  const cy = mode === 'weekly' ? 166 : 170;
  const containerWidthRef = useRef(340);

  // Stable primitive period key so tapping days in the SAME week/month/year never rebuilds nodes!
  const anchorYear = anchorDate.getFullYear();
  const anchorMonth = anchorDate.getMonth();
  const weekMondayKey = useMemo(() => {
    const monOffset = (anchorDate.getDay() + 6) % 7;
    return toDateKey(addDays(anchorDate, -monOffset));
  }, [anchorDate]);

  const { nodes, linkW, linkH, strokeW, pinW, pinH } = useMemo(() => {
    const todayKey = todayKeyProp ?? toDateKey(getTodayDate());
    const freezeSet = new Set(freezeDates ?? []);
    const freezeSig = freezeDates && freezeDates.length > 0 ? freezeDates.join(',') : '';
    const cacheMap = getCachedNodesMap(completions, habits);
    const installSuffix = `${installedAt ?? ''}|${freezeSig}`;
    const cacheKey =
      mode === 'weekly'
        ? `w_${weekMondayKey}_${todayKey}_${installSuffix}`
        : mode === 'monthly'
        ? `m_${anchorYear}_${anchorMonth}_${todayKey}_${installSuffix}`
        : `y_${anchorYear}_${todayKey}_${installSuffix}`;

    if (mode === 'weekly') {
      const cached = cacheMap.get(cacheKey);
      if (cached) {
        return { nodes: cached, linkW: 46, linkH: 22, strokeW: 4.1, pinW: 16, pinH: 6.4 };
      }

      const [wy, wm, wd] = weekMondayKey.split('-').map(Number);
      const monday = new Date(wy, wm - 1, wd);
      const items: ChainNode[] = [];

      const prevSun = addDays(monday, -1);
      const prevSunKey = toDateKey(prevSun);
      const prevSunFuture = prevSunKey > todayKey;
      const prevSunRatio = prevSunFuture
        ? 0
        : getCompletionRatio(prevSunKey, completions, habits, 'all');
      items.push({
        id: `ghost_prev_${prevSunKey}`,
        dateKey: prevSunKey,
        x: -8,
        y: 110,
        deg: 0,
        ratio: prevSunRatio,
        isFuture: prevSunFuture,
        isToday: false,
        isDone: !prevSunFuture && prevSunRatio >= 0.75,
        isMissed: false,
        isGhostEdge: true,
        breakOffsetX: 0,
        breakOffsetY: 0,
      });

      for (let i = 0; i < 7; i += 1) {
        const d = addDays(monday, i);
        const key = toDateKey(d);
        const isFuture = key > todayKey;
        const ratio = isFuture ? 0 : getCompletionRatio(key, completions, habits, 'all');
        const isPreInstall = Boolean(installedAt && key < installedAt && ratio === 0);
        const isFrozen = !isFuture && freezeSet.has(key);
        const pt = WEEKLY_GEO[i];

        items.push({
          id: key,
          dateKey: key,
          x: pt.x,
          y: pt.y,
          deg: pt.deg,
          label: DAYS_SHORT_TR[d.getDay()],
          ratio,
          isFuture: isFuture || isPreInstall,
          isToday: key === todayKey,
          isDone: !isFuture && ratio >= 0.75,
          isFrozen,
          isMissed: !isFuture && !isPreInstall && !isFrozen && key !== todayKey && ratio === 0,
          breakOffsetX: pt.breakOffsetX,
          breakOffsetY: pt.breakOffsetY,
        });
      }

      const nextMon = addDays(monday, 7);
      const nextMonKey = toDateKey(nextMon);
      const nextMonFuture = nextMonKey > todayKey;
      const nextMonRatio = nextMonFuture
        ? 0
        : getCompletionRatio(nextMonKey, completions, habits, 'all');
      items.push({
        id: `ghost_next_${nextMonKey}`,
        dateKey: nextMonKey,
        x: 348,
        y: 110,
        deg: 0,
        ratio: nextMonRatio,
        isFuture: nextMonFuture,
        isToday: false,
        isDone: !nextMonFuture && nextMonRatio >= 0.75,
        isMissed: false,
        isGhostEdge: true,
        breakOffsetX: 0,
        breakOffsetY: 0,
      });

      cacheMap.set(cacheKey, items);
      return { nodes: items, linkW: 46, linkH: 22, strokeW: 4.1, pinW: 16, pinH: 6.4 };
    }

    if (mode === 'monthly') {
      const daysInMonth = new Date(anchorYear, anchorMonth + 1, 0).getDate();
      const geo = getCachedSpiralGeometry('monthly', daysInMonth);
      const cached = cacheMap.get(cacheKey);
      if (cached) {
        return {
          nodes: cached,
          linkW: geo.linkW,
          linkH: geo.linkH,
          strokeW: geo.strokeW,
          pinW: geo.pinW,
          pinH: geo.pinH,
        };
      }
      const items: ChainNode[] = [];

      const prevMonthLast = new Date(anchorYear, anchorMonth, 0);
      const prevMonthLastKey = toDateKey(prevMonthLast);
      const prevMonthFuture = prevMonthLastKey > todayKey;
      const prevMonthRatio = prevMonthFuture
        ? 0
        : getCompletionRatio(prevMonthLastKey, completions, habits, 'all');
      items.push({
        id: `ghost_m_prev_${prevMonthLastKey}`,
        dateKey: prevMonthLastKey,
        ...geo.prevGhost,
        ratio: prevMonthRatio,
        isFuture: prevMonthFuture,
        isToday: false,
        isDone: !prevMonthFuture && prevMonthRatio >= 0.75,
        isMissed: false,
        isGhostEdge: true,
      });

      const ymPrefix = `${anchorYear}-${String(anchorMonth + 1).padStart(2, '0')}-`;
      for (let i = 0; i < daysInMonth; i += 1) {
        const key = `${ymPrefix}${String(i + 1).padStart(2, '0')}`;
        const isFuture = key > todayKey;
        const ratio = isFuture ? 0 : getCompletionRatio(key, completions, habits, 'all');
        const isPreInstall = Boolean(installedAt && key < installedAt && ratio === 0);
        const isFrozen = !isFuture && freezeSet.has(key);
        const pt = geo.points[i];

        items.push({
          id: key,
          dateKey: key,
          ...pt,
          ratio,
          isFuture: isFuture || isPreInstall,
          isToday: key === todayKey,
          isDone: !isFuture && ratio >= 0.75,
          isFrozen,
          isMissed: !isFuture && !isPreInstall && !isFrozen && key !== todayKey && ratio === 0,
        });
      }

      const nextMonthFirst = new Date(anchorYear, anchorMonth + 1, 1);
      const nextMonthFirstKey = toDateKey(nextMonthFirst);
      const nextMonthFuture = nextMonthFirstKey > todayKey;
      const nextMonthRatio = nextMonthFuture
        ? 0
        : getCompletionRatio(nextMonthFirstKey, completions, habits, 'all');
      items.push({
        id: `ghost_m_next_${nextMonthFirstKey}`,
        dateKey: nextMonthFirstKey,
        ...geo.nextGhost,
        ratio: nextMonthRatio,
        isFuture: nextMonthFuture,
        isToday: false,
        isDone: !nextMonthFuture && nextMonthRatio >= 0.75,
        isMissed: false,
        isGhostEdge: true,
      });

      cacheMap.set(cacheKey, items);
      return {
        nodes: items,
        linkW: geo.linkW,
        linkH: geo.linkH,
        strokeW: geo.strokeW,
        pinW: geo.pinW,
        pinH: geo.pinH,
      };
    }

    // Yearly: 52 tightly interlocked weekly links with cached spiral geometry & WeakMap node cache
    const totalWeeks = 52;
    const geo = getCachedSpiralGeometry('yearly', totalWeeks);
    const cached = cacheMap.get(cacheKey);
    if (cached) {
      return {
        nodes: cached,
        linkW: geo.linkW,
        linkH: geo.linkH,
        strokeW: geo.strokeW,
        pinW: geo.pinW,
        pinH: geo.pinH,
      };
    }

    const jan1 = new Date(anchorYear, 0, 1);
    const items: ChainNode[] = [];

    const prevYearWeekStart = addDays(jan1, -7);
    const prevYearKey = toDateKey(prevYearWeekStart);
    const prevYearFuture = prevYearKey > todayKey;
    let prevSum = 0;
    let prevCount = 0;
    for (let d = 0; d < 7; d += 1) {
      const dk = toDateKey(addDays(prevYearWeekStart, d));
      if (dk <= todayKey) {
        prevSum += getCompletionRatio(dk, completions, habits, 'all');
        prevCount += 1;
      }
    }
    const prevYearAvg = prevCount > 0 ? prevSum / prevCount : 0;
    items.push({
      id: `ghost_y_prev_${anchorYear}`,
      dateKey: prevYearKey,
      ...geo.prevGhost,
      ratio: prevYearAvg,
      isFuture: prevYearFuture,
      isToday: false,
      isDone: !prevYearFuture && prevYearAvg >= 0.7,
      isMissed: false,
      isGhostEdge: true,
    });

    for (let w = 0; w < totalWeeks; w += 1) {
      const weekStart = addDays(jan1, w * 7);
      const weekStartKey = toDateKey(weekStart);
      const weekEndKey = toDateKey(addDays(weekStart, 6));
      const isFuture = weekStartKey > todayKey;
      const isCurrentWeek = todayKey >= weekStartKey && todayKey <= weekEndKey;

      let sum = 0;
      let counted = 0;
      if (!isFuture) {
        for (let d = 0; d < 7; d += 1) {
          const dk = toDateKey(addDays(weekStart, d));
          if (dk <= todayKey) {
            const r = getCompletionRatio(dk, completions, habits, 'all');
            if (installedAt && dk < installedAt && r === 0) continue;
            sum += r;
            counted += 1;
          }
        }
      }
      const avgRatio = counted > 0 ? sum / counted : 0;
      const isPreInstallWeek = Boolean(
        installedAt && weekEndKey < installedAt && avgRatio === 0
      );
      const key = isCurrentWeek ? todayKey : weekStartKey;
      const pt = geo.points[w];

      items.push({
        id: `y_${anchorYear}_w_${w}`,
        dateKey: key,
        weekStartKey,
        weekEndKey,
        ...pt,
        ratio: avgRatio,
        isFuture: isFuture || isPreInstallWeek,
        isToday: isCurrentWeek,
        isDone: !isFuture && !isPreInstallWeek && avgRatio >= 0.7,
        isMissed: !isFuture && !isPreInstallWeek && !isCurrentWeek && counted > 0 && avgRatio < 0.2,
      });
    }

    const nextYearKey = toDateKey(addDays(jan1, totalWeeks * 7));
    items.push({
      id: `ghost_y_next_${anchorYear}`,
      dateKey: nextYearKey,
      ...geo.nextGhost,
      ratio: 0,
      isFuture: nextYearKey > todayKey,
      isToday: false,
      isDone: false,
      isMissed: false,
      isGhostEdge: true,
    });

    cacheMap.set(cacheKey, items);
    return {
      nodes: items,
      linkW: geo.linkW,
      linkH: geo.linkH,
      strokeW: geo.strokeW,
      pinW: geo.pinW,
      pinH: geo.pinH,
    };
  }, [mode, weekMondayKey, anchorYear, anchorMonth, completions, habits, installedAt, todayKeyProp, freezeDates]);

  const snappedTemplate = useMemo(
    () => buildSnappedLinkPaths(linkW, linkH),
    [linkW, linkH]
  );

  const safeCenterLabel =
    centerLabel.length > 13 ? `${centerLabel.slice(0, 12)}…` : centerLabel;

  const isWeekly = mode === 'weekly';
  const isMonthly = mode === 'monthly';
  const svgHeight = isWeekly ? 226 : 316;
  const vbW = 340;
  const vbH = isWeekly ? 232 : 340;
  const viewBox = isWeekly ? '0 0 340 232' : '0 0 340 340';
  const splitShift = isWeekly ? 1.8 : isMonthly ? 1.45 : 1.2;

  const selectedNode = useMemo(() => {
    for (let i = 0; i < nodes.length; i += 1) {
      const item = nodes[i];
      if (item.isGhostEdge) continue;
      if (
        item.weekStartKey && item.weekEndKey
          ? selectedDateKey >= item.weekStartKey && selectedDateKey <= item.weekEndKey
          : item.dateKey === selectedDateKey
      ) {
        return item;
      }
    }
    return null;
  }, [nodes, selectedDateKey]);

  const handleLayout = useCallback((e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0) containerWidthRef.current = w;
  }, []);

  // Single coordinate hit-test handler -> zero per-node onPress closures across 9..54 links!
  const handleSvgPress = useCallback(
    (e: GestureResponderEvent) => {
      const w = containerWidthRef.current;
      if (w <= 0) return;
      const { locationX, locationY } = e.nativeEvent;
      // PreserveAspectRatio xMidYMid meet projection into viewBox coordinates
      const scale = Math.min(w / vbW, svgHeight / vbH);
      const offsetX = (w - vbW * scale) / 2;
      const offsetY = (svgHeight - vbH * scale) / 2;
      const svgX = (locationX - offsetX) / scale;
      const svgY = (locationY - offsetY) / scale;

      const hitRadius = isWeekly ? 28 : isMonthly ? 21 : 17;
      const maxDistSq = hitRadius * hitRadius;
      let bestNode: ChainNode | null = null;
      let bestDistSq = maxDistSq;

      for (let i = 0; i < nodes.length; i += 1) {
        const item = nodes[i];
        if (item.isGhostEdge) continue;
        const rx = item.x + (item.isMissed ? item.breakOffsetX : 0);
        const ry = item.y + (item.isMissed ? item.breakOffsetY : 0);
        const dx = svgX - rx;
        const dy = svgY - ry;
        const dSq = dx * dx + dy * dy;
        if (dSq <= bestDistSq) {
          bestDistSq = dSq;
          bestNode = item;
        }
      }

      if (bestNode) {
        onSelectDateKey(bestNode.dateKey);
      }
    },
    [nodes, vbH, svgHeight, isWeekly, isMonthly, onSelectDateKey]
  );

  return (
    <Pressable onLayout={handleLayout} onPress={handleSvgPress} style={styles.container}>
      <Svg width="100%" height={svgHeight} viewBox={viewBox} pointerEvents="none">
        {/* Memoized static links + bridge pins — zero re-renders on day selection or score change! */}
        <ChainStaticLayer
          mode={mode}
          cy={cy}
          nodes={nodes}
          linkW={linkW}
          linkH={linkH}
          strokeW={strokeW}
          pinW={pinW}
          pinH={pinH}
          snappedTemplate={snappedTemplate}
          palette={palette}
        />

        {/* Lightweight 1-node Selection Overlay */}
        {selectedNode && (() => {
          const rx = selectedNode.x + (selectedNode.isMissed ? selectedNode.breakOffsetX : 0);
          const ry = selectedNode.y + (selectedNode.isMissed ? selectedNode.breakOffsetY : 0);
          return (
            <G>
              {!selectedNode.isToday && (
                <Circle
                  cx={rx}
                  cy={ry}
                  r={isWeekly ? 21 : isMonthly ? 16 : 13.5}
                  fill={isDark ? 'rgba(248, 250, 252, 0.11)' : 'rgba(15, 23, 42, 0.08)'}
                />
              )}
              <G transform={`translate(${rx.toFixed(1)}, ${ry.toFixed(1)}) rotate(${selectedNode.deg.toFixed(1)})`}>
                {selectedNode.isMissed ? (
                  <>
                    <G transform={`translate(${(-splitShift).toFixed(1)}, 1) rotate(-11)`}>
                      <Path
                        d={snappedTemplate.left}
                        fill="none"
                        stroke={palette.ink}
                        strokeWidth={strokeW + 0.9}
                        strokeLinecap="round"
                      />
                    </G>
                    <G transform={`translate(${splitShift.toFixed(1)}, 1) rotate(11)`}>
                      <Path
                        d={snappedTemplate.right}
                        fill="none"
                        stroke={palette.ink}
                        strokeWidth={strokeW + 0.9}
                        strokeLinecap="round"
                      />
                    </G>
                  </>
                ) : (
                  <Rect
                    x={-linkW / 2}
                    y={-linkH / 2}
                    width={linkW}
                    height={linkH}
                    rx={linkH / 2}
                    fill="none"
                    stroke={palette.ink}
                    strokeWidth={strokeW + 1}
                  />
                )}
              </G>
            </G>
          );
        })()}

        {/* Weekly weekday labels (7 lightweight labels) */}
        {isWeekly &&
          nodes.map((item, idx) => {
            if (!item.label) return null;
            const isSelected = !item.isGhostEdge && item.dateKey === selectedDateKey;
            return (
              <SvgText
                key={`lbl_${idx}`}
                x={item.x}
                y={item.y - 23}
                textAnchor="middle"
                alignmentBaseline="middle"
                fontSize={10}
                fontFamily={isSelected || item.isToday ? FONTS.bodyBold : FONTS.bodySemiBold}
                fill={
                  item.isToday
                    ? palette.blue
                    : item.isMissed
                    ? palette.rose
                    : isSelected
                    ? palette.ink
                    : palette.muted
                }
              >
                {item.label}
              </SvgText>
            );
          })}

        {/* Center Score Medallion Text (no period eyebrow inside Weekly medallion) */}
        {!isWeekly && (
          <SvgText
            x={CX}
            y={cy - 17}
            textAnchor="middle"
            fontSize={8.5}
            fontFamily={FONTS.bodyBold}
            fill={palette.muted}
          >
            {safeCenterLabel}
          </SvgText>
        )}
        <SvgText
          x={CX}
          y={isWeekly ? cy - 1 : cy + 9}
          textAnchor="middle"
          fontSize={30}
          fontFamily={FONTS.displayBold}
          fill={palette.ink}
        >
          {String(score)}
        </SvgText>
        <SvgText
          x={CX}
          y={isWeekly ? cy + 11 : cy + 22}
          textAnchor="middle"
          fontSize={8}
          fontFamily={FONTS.bodyBold}
          fill={palette.blue}
        >
          ZİNCİR SKORU
        </SvgText>
        <G transform={`translate(${CX - 9.5}, ${isWeekly ? cy + 16 : cy + 28}) scale(0.78)`}>
          <Circle cx={7} cy={6} r={4.6} stroke={palette.mutedLight} strokeWidth={2} fill="none" />
          <Circle cx={16.5} cy={6} r={4.6} stroke={palette.mutedLight} strokeWidth={2} fill="none" />
        </G>
      </Svg>
    </Pressable>
  );
}

export const SpiralChainView = React.memo(SpiralChainViewInner);

const styles = StyleSheet.create({
  container: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
