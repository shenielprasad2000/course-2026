import { useMemo } from 'react';
import { Platform, StyleSheet, type TextStyle, useColorScheme } from 'react-native';
import type { Tone } from './format';

export type { Tone };
export { toneFor } from './format';

/**
 * iOS 26 look (the "AXS Inventory Preview" mockup built on the iOS 26 kit).
 *
 * Two kinds of colour:
 * - `sys*`: the vivid iOS system colours, for icon tiles, severity stripes, dots and glass tints.
 * - `tint`, `destructive`, `*Text`: darker variants for text and filled buttons, so every label stays
 *   at 4.5:1 or better in poor light (stock iOS blue is only 3.5:1 on white).
 */
export interface Palette {
  readonly dark: boolean;
  // system colours
  readonly sysBlue: string;
  readonly sysGreen: string;
  readonly sysOrange: string;
  readonly sysRed: string;
  readonly sysIndigo: string;
  readonly sysTeal: string;
  readonly sysPurple: string;
  readonly sysBrown: string;
  readonly sysGray: string;
  // text and actions
  readonly tint: string;
  readonly tintFill: string;
  readonly onTint: string;
  readonly destructive: string;
  readonly label: string;
  readonly secondaryLabel: string;
  readonly tertiaryLabel: string;
  readonly placeholder: string;
  // surfaces
  readonly background: string;
  readonly cell: string;
  readonly cellPressed: string;
  readonly separator: string;
  readonly fill: string;
  readonly fillStrong: string;
  readonly glass: string;
  readonly glassBorder: string;
  readonly glassTint: 'light' | 'dark';
  readonly shadow: string;
  readonly scrim: string;
  // status pills: background / text
  readonly pill: Record<Tone, { bg: string; fg: string }>;
}

const light: Palette = {
  dark: false,
  sysBlue: '#0088FF', sysGreen: '#34C759', sysOrange: '#FF8D28', sysRed: '#FF383C', sysIndigo: '#6155F5',
  sysTeal: '#00C3D0', sysPurple: '#CB30E0', sysBrown: '#AC7F5E', sysGray: '#8E8E93',
  tint: '#0068DA', tintFill: '#0068DA', onTint: '#FFFFFF', destructive: '#D70015',
  label: '#000000', secondaryLabel: '#6C6C70', tertiaryLabel: '#8E8E93', placeholder: '#6C6C70',
  background: '#F2F2F7', cell: '#FFFFFF', cellPressed: '#E5E5EA', separator: 'rgba(60,60,67,0.18)',
  fill: 'rgba(120,120,128,0.12)', fillStrong: 'rgba(120,120,128,0.2)',
  glass: 'rgba(255,255,255,0.78)', glassBorder: 'rgba(255,255,255,0.95)', glassTint: 'light',
  shadow: '#000000', scrim: 'rgba(0,0,0,0.28)',
  pill: {
    gray: { bg: 'rgba(120,120,128,0.16)', fg: '#3C3C43' },
    blue: { bg: 'rgba(0,136,255,0.14)', fg: '#00489A' },
    green: { bg: 'rgba(52,199,89,0.18)', fg: '#1B6B30' },
    orange: { bg: 'rgba(255,141,40,0.2)', fg: '#8A3D00' },
    red: { bg: 'rgba(255,56,60,0.14)', fg: '#A3000F' },
    indigo: { bg: 'rgba(97,85,245,0.14)', fg: '#3A2FB8' },
  },
};

const dark: Palette = {
  dark: true,
  sysBlue: '#0091FF', sysGreen: '#30D158', sysOrange: '#FF9230', sysRed: '#FF4245', sysIndigo: '#6D7CFF',
  sysTeal: '#00D2E0', sysPurple: '#DB34F2', sysBrown: '#B78A66', sysGray: '#8E8E93',
  tint: '#4DA6FF', tintFill: '#0068DA', onTint: '#FFFFFF', destructive: '#FF6961',
  label: '#FFFFFF', secondaryLabel: '#AEAEB2', tertiaryLabel: '#8E8E93', placeholder: '#AEAEB2',
  background: '#000000', cell: '#1C1C1E', cellPressed: '#2C2C2E', separator: 'rgba(84,84,88,0.6)',
  fill: 'rgba(118,118,128,0.24)', fillStrong: 'rgba(118,118,128,0.36)',
  glass: 'rgba(40,40,44,0.78)', glassBorder: 'rgba(255,255,255,0.14)', glassTint: 'dark',
  shadow: '#000000', scrim: 'rgba(0,0,0,0.5)',
  pill: {
    gray: { bg: 'rgba(118,118,128,0.3)', fg: '#E5E5EA' },
    blue: { bg: 'rgba(0,145,255,0.24)', fg: '#9CCBFF' },
    green: { bg: 'rgba(48,209,88,0.22)', fg: '#8EE6A6' },
    orange: { bg: 'rgba(255,146,48,0.24)', fg: '#FFC48F' },
    red: { bg: 'rgba(255,66,69,0.24)', fg: '#FFA3A3' },
    indigo: { bg: 'rgba(109,124,255,0.26)', fg: '#B9C1FF' },
  },
};

/** Follows the phone's light / dark setting, like the mockup. */
export function useTheme(): Palette {
  return useColorScheme() === 'dark' ? dark : light;
}

const cache = new WeakMap<(c: Palette) => unknown, { light?: unknown; dark?: unknown }>();

/** `const s = useStyles(makeStyles)`: a StyleSheet built once per colour scheme. */
export function useStyles<T>(factory: (c: Palette) => T): T {
  const c = useTheme();
  return useMemo(() => {
    let entry = cache.get(factory);
    if (!entry) {
      entry = {};
      cache.set(factory, entry);
    }
    const key = c.dark ? 'dark' : 'light';
    if (!entry[key]) entry[key] = factory(c);
    return entry[key] as T;
  }, [c, factory]);
}

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { control: 12, cell: 26, tile: 7, sheet: 34, pill: 999 } as const;

export const sizes = {
  row: 52,
  rowTall: 64,
  tile: 30,
  barButton: 44,
  touch: 44,
  tabBar: 62,
  button: 50,
  buttonLarge: 54,
  column: 640,
} as const;

/** iOS text styles (Dynamic Type "Large"). */
export const type = StyleSheet.create({
  largeTitle: { fontSize: 34, lineHeight: 41, fontWeight: '700', letterSpacing: 0.37 },
  title1: { fontSize: 28, lineHeight: 34, fontWeight: '700', letterSpacing: 0.36 },
  title2: { fontSize: 22, lineHeight: 28, fontWeight: '700', letterSpacing: 0.35 },
  title3: { fontSize: 20, lineHeight: 25, fontWeight: '600', letterSpacing: 0.38 },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600', letterSpacing: -0.43 },
  body: { fontSize: 17, lineHeight: 22, letterSpacing: -0.43 },
  callout: { fontSize: 16, lineHeight: 21, letterSpacing: -0.31 },
  subheadline: { fontSize: 15, lineHeight: 20, letterSpacing: -0.23 },
  footnote: { fontSize: 13, lineHeight: 18, letterSpacing: -0.08 },
  caption: { fontSize: 12, lineHeight: 16 },
});

/** Quantities line up in columns. */
export const tabular: TextStyle = { fontVariant: ['tabular-nums'] };

export function shadow(c: Palette, level: 1 | 2 = 1) {
  return Platform.select({
    web: { boxShadow: level === 1 ? '0 2px 10px rgba(0,0,0,0.10)' : '0 10px 30px rgba(0,0,0,0.18)' } as object,
    default: {
      shadowColor: c.shadow,
      shadowOpacity: c.dark ? 0.5 : level === 1 ? 0.1 : 0.18,
      shadowRadius: level === 1 ? 8 : 18,
      shadowOffset: { width: 0, height: level === 1 ? 2 : 8 },
      elevation: level === 1 ? 3 : 8,
    },
  });
}

/** Severity colour for the stripe and tile of an alert. */
export function severityColor(c: Palette, severity: unknown): string {
  switch (String(severity).toLowerCase()) {
    case 'critical': return c.sysRed;
    case 'warning': return c.sysOrange;
    case 'info': return c.sysBlue;
    default: return c.sysGray;
  }
}
