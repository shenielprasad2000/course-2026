import { BlurView } from 'expo-blur';
import { type ReactNode, useEffect, useRef } from 'react';
import {
  AccessibilityInfo, ActivityIndicator, Animated, Platform, Pressable, ScrollView, type StyleProp, StyleSheet, Text, TextInput,
  type TextInputProps, View, type ViewStyle,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { labelOf } from '../format';
import { type Palette, type Tone, radius, shadow, sizes, spacing, toneFor, type, useStyles, useTheme } from '../theme';
import { Icon, type IconName } from './Icon';

// ---------------------------------------------------------------------------------------------
// Liquid Glass: blur + translucent fill + bright hairline edge. Used by the bars and bar buttons.
// ---------------------------------------------------------------------------------------------
export function Glass({ children, style, radius: r = radius.pill, contentStyle }: {
  children?: ReactNode; style?: StyleProp<ViewStyle>; radius?: number; contentStyle?: StyleProp<ViewStyle>;
}) {
  const c = useTheme();
  return (
    <View style={[{ borderRadius: r }, shadow(c, 1), style]}>
      <View style={[styles.glassClip, { borderRadius: r, borderColor: c.glassBorder }, contentStyle]}>
        <BlurView intensity={40} tint={c.dark ? 'systemChromeMaterialDark' : 'systemChromeMaterialLight'} style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: c.glass }]} />
        {/* Own layer above the blur: on the web, positioned layers would otherwise paint over a bare SVG. */}
        <View style={styles.layer}>{children}</View>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------------------------
export type ButtonVariant = 'filled' | 'gray' | 'tinted' | 'destructive' | 'plain';

/** Capsule button. One `filled` button per screen is the primary action. */
export function Button({
  title, onPress, variant = 'filled', size = 'md', block, icon, disabled, loading, style, accessibilityLabel,
}: {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  block?: boolean;
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const c = useTheme();
  const look = {
    filled: { bg: c.tintFill, fg: c.onTint },
    gray: { bg: c.fillStrong, fg: c.tint },
    tinted: { bg: c.pill.blue.bg, fg: c.dark ? c.tint : c.pill.blue.fg },
    destructive: { bg: c.pill.red.bg, fg: c.destructive },
    plain: { bg: 'transparent', fg: c.tint },
  }[variant];
  const height = size === 'lg' ? sizes.buttonLarge : size === 'md' ? sizes.button : 36;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      onPress={onPress}
      disabled={disabled || loading}
      hitSlop={size === 'sm' ? 6 : 0}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: look.bg, minHeight: height, paddingHorizontal: size === 'sm' ? 14 : 20, opacity: disabled ? 0.45 : pressed ? 0.72 : 1 },
        block ? { alignSelf: 'stretch' } : { alignSelf: 'flex-start' },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={look.fg} /> : (
        <View style={styles.buttonInner}>
          {icon ? <Icon name={icon} color={look.fg} size={size === 'sm' ? 17 : 21} strokeWidth={2} /> : null}
          <Text style={[size === 'sm' ? type.subheadline : type.body, { color: look.fg, fontWeight: '600' }]} numberOfLines={1}>{title}</Text>
        </View>
      )}
    </Pressable>
  );
}

/** Round glass button for navigation bars and sheet toolbars. `prominent` = the confirm action. */
export function BarButton({
  icon, text, onPress, label, prominent, disabled, loading,
}: {
  icon?: IconName;
  text?: string;
  onPress: () => void;
  label: string;
  prominent?: boolean;
  disabled?: boolean;
  loading?: boolean;
}) {
  const c = useTheme();
  const fg = prominent ? c.onTint : c.label;
  const inner = loading ? <ActivityIndicator color={fg} /> : icon ? <Icon name={icon} color={fg} size={21} strokeWidth={2.1} /> : (
    <Text style={[type.body, { color: fg, fontWeight: '600' }]}>{text}</Text>
  );
  const box: ViewStyle = { height: sizes.barButton, minWidth: sizes.barButton, paddingHorizontal: text ? 16 : 0, alignItems: 'center', justifyContent: 'center' };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || loading }}
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => ({ opacity: disabled ? 0.4 : pressed ? 0.6 : 1, transform: [{ scale: pressed ? 0.96 : 1 }] })}
    >
      {prominent ? (
        <View style={[box, { borderRadius: radius.pill, backgroundColor: c.tintFill }, shadow(c, 1)]}>{inner}</View>
      ) : (
        <Glass contentStyle={box}>{inner}</Glass>
      )}
    </Pressable>
  );
}

// ---------------------------------------------------------------------------------------------
// Status: pill, badge, dot
// ---------------------------------------------------------------------------------------------
/** Status pill. Always carries text, so colour is never the only signal. */
export function Pill({ value, text, tone }: { value?: unknown; text?: string; tone?: Tone }) {
  const c = useTheme();
  const shown = text ?? labelOf(value);
  if (!shown) return null;
  const t = c.pill[tone ?? toneFor(String(value ?? text ?? ''))];
  return (
    <View style={[styles.pill, { backgroundColor: t.bg }]}>
      <Text style={[styles.pillText, { color: t.fg }]} numberOfLines={1}>{shown}</Text>
    </View>
  );
}

/** Count badge (red), or gray for counts that are not urgent. */
export function Badge({ count, gray, small }: { count: number; gray?: boolean; small?: boolean }) {
  const c = useTheme();
  const size = small ? 18 : 22;
  return (
    <View style={[styles.badge, { minWidth: size, height: size, borderRadius: size / 2, backgroundColor: gray ? c.sysGray : c.sysRed }]}>
      <Text style={[styles.badgeText, small && { fontSize: 11 }]}>{count > 99 ? '99+' : count}</Text>
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// Choosing: segmented control and chips
// ---------------------------------------------------------------------------------------------
export function Segmented<T extends string>({
  options, value, onChange, label,
}: {
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  const s = useStyles(makeStyles);
  return (
    <View style={s.segmented} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            onPress={() => onChange(option.value)}
            hitSlop={{ top: 6, bottom: 6 }}
            style={[s.segment, selected && s.segmentOn]}
          >
            <Text style={[s.segmentText, selected && { fontWeight: '600' }]} numberOfLines={1}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Horizontally scrolling filter chips. `allowClear` lets a tap on the selected chip clear it. */
export function Chips<T extends string>({
  options, value, onChange, label, allowClear, labelOf: label2,
}: {
  options: readonly T[];
  value: T | '' | null | undefined;
  onChange: (value: T | '') => void;
  label: string;
  allowClear?: boolean;
  labelOf?: (option: T) => string;
}) {
  const s = useStyles(makeStyles);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips} accessibilityRole="radiogroup" accessibilityLabel={label} keyboardShouldPersistTaps="handled">
      {options.map((option) => {
        const selected = option === value;
        return (
          <Pressable
            key={option}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            onPress={() => onChange(selected && allowClear ? '' : option)}
            hitSlop={{ top: 4, bottom: 4 }}
            style={({ pressed }) => [s.chip, selected && s.chipOn, pressed && { opacity: 0.75 }]}
          >
            <Text style={[s.chipText, selected && s.chipTextOn]}>{(label2 ?? labelOf)(option)}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

// ---------------------------------------------------------------------------------------------
// Text entry
// ---------------------------------------------------------------------------------------------
export function SearchBar({ value, onChangeText, placeholder, label }: { value: string; onChangeText: (text: string) => void; placeholder: string; label: string }) {
  const c = useTheme();
  const s = useStyles(makeStyles);
  return (
    <View style={s.search}>
      <Icon name="search" size={19} color={c.secondaryLabel} strokeWidth={2} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={c.placeholder}
        accessibilityLabel={label}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        style={s.searchInput}
      />
      {value ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={10} onPress={() => onChangeText('')} style={s.clear}>
          <Icon name="xmark" size={12} color={c.cell} strokeWidth={3} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Rounded filled field (sign-in, manual code entry). Forms use `FieldRow` in List instead. */
export function TextField({
  error, help, label, ...input
}: TextInputProps & { error?: string; help?: string; label: string }) {
  const c = useTheme();
  const s = useStyles(makeStyles);
  return (
    <View>
      <TextInput
        placeholderTextColor={c.placeholder}
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabel={label}
        placeholder={input.placeholder ?? label}
        {...input}
        style={[s.field, error ? { borderColor: c.destructive, borderWidth: 1.5 } : null, input.style]}
      />
      {error ? <Text style={s.fieldError} accessibilityLiveRegion="polite">{error}</Text> : help ? <Text style={s.fieldHelp}>{help}</Text> : null}
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// Identity: avatar and app mark (gradient as in the mockup)
// ---------------------------------------------------------------------------------------------
function GradientFill({ id, r }: { id: string; r: number | string }) {
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
      <Defs>
        <LinearGradient id={id} x1="0.2" y1="0" x2="0.8" y2="1">
          <Stop offset="0" stopColor="#3D8BFF" />
          <Stop offset="1" stopColor="#0A4FC4" />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" rx={r} ry={r} fill={`url(#${id})`} />
    </Svg>
  );
}

export function Avatar({ text, size = 44, label }: { text: string; size?: number; label: string }) {
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessibilityRole="image" accessibilityLabel={label}>
      <GradientFill id={`av${size}`} r={size / 2} />
      <Text style={{ color: '#fff', fontSize: size * 0.4, fontWeight: '600' }}>{text}</Text>
    </View>
  );
}

export function AppMark({ size = 78 }: { size?: number }) {
  return (
    <View style={[{ width: size, height: size, borderRadius: size * 0.28, alignItems: 'center', justifyContent: 'center' }, styles.markShadow]}>
      <GradientFill id="mark" r={size * 0.28} />
      <View style={styles.layer}><Icon name="box" size={size * 0.52} color="#fff" strokeWidth={1.7} /></View>
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// States: loading, empty, error
// ---------------------------------------------------------------------------------------------
export function Loading({ label = 'Loading' }: { label?: string }) {
  const c = useTheme();
  return (
    <View style={styles.center} accessibilityLabel={label}>
      <ActivityIndicator size="large" color={c.secondaryLabel} />
    </View>
  );
}

/** Grey placeholder rows while a list loads. The pulse stops when Reduce Motion is on. */
export function SkeletonRows({ rows = 6 }: { rows?: number }) {
  const s = useStyles(makeStyles);
  const pulse = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    let live = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce || !live) return;
      loop = Animated.loop(Animated.sequence([
        Animated.timing(pulse, { toValue: 0.45, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
      ]));
      loop.start();
    });
    return () => {
      live = false;
      loop?.stop();
    };
  }, [pulse]);
  return (
    <Animated.View style={[s.skeletonGroup, { opacity: pulse }]} accessibilityLabel="Loading" accessibilityRole="progressbar">
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={[s.skeletonRow, i > 0 && s.skeletonSep]}>
          <View style={[s.skeletonBar, { width: `${55 + ((i * 17) % 30)}%` }]} />
          <View style={[s.skeletonBar, { width: '35%', height: 10, marginTop: 8 }]} />
        </View>
      ))}
    </Animated.View>
  );
}

export function EmptyState({ icon, title, message, action }: { icon: IconName; title: string; message?: string; action?: ReactNode }) {
  const c = useTheme();
  const s = useStyles(makeStyles);
  return (
    <View style={s.empty} accessibilityRole="summary">
      <Icon name={icon} size={46} color={c.tertiaryLabel} strokeWidth={1.6} />
      <Text style={s.emptyTitle}>{title}</Text>
      {message ? <Text style={s.emptyText}>{message}</Text> : null}
      {action ? <View style={{ marginTop: spacing.md }}>{action}</View> : null}
    </View>
  );
}

export function ErrorView({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <EmptyState
      icon="warning"
      title="Couldn't load this"
      message={message}
      action={onRetry ? <Button title="Try again" variant="gray" onPress={onRetry} /> : undefined}
    />
  );
}

/** Inline problem message (a save that failed). Read out by screen readers when it appears. */
export function ErrorNote({ message, style }: { message: string | null | undefined; style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  const s = useStyles(makeStyles);
  if (!message) return null;
  return (
    <View style={[s.note, style]} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Icon name="warning" size={20} color={c.destructive} strokeWidth={2} />
      <Text style={s.noteText}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  glassClip: { overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  layer: { position: 'relative', zIndex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  button: { borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  buttonInner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  pill: { borderRadius: 10, paddingHorizontal: 9, paddingVertical: 2, alignSelf: 'center', flexShrink: 0 },
  pillText: { fontSize: 13, lineHeight: 18, fontWeight: '600' },
  badge: { paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#fff', fontSize: 13, fontWeight: '600', ...{ fontVariant: ['tabular-nums'] } },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  markShadow: Platform.select({
    web: { boxShadow: '0 8px 20px rgba(10,79,196,0.35)' } as object,
    default: { shadowColor: '#0A4FC4', shadowOpacity: 0.35, shadowRadius: 12, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
  }) as ViewStyle,
});

function makeStyles(c: Palette) {
  return StyleSheet.create({
    segmented: { flexDirection: 'row', backgroundColor: c.fillStrong, borderRadius: radius.pill, padding: 3, minHeight: 40 },
    segment: { flex: 1, minHeight: 34, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.sm },
    segmentOn: { backgroundColor: c.dark ? '#636366' : '#FFFFFF', ...(shadow(c, 1) as object) },
    segmentText: { ...type.subheadline, color: c.label },
    chips: { gap: spacing.sm, paddingHorizontal: spacing.lg },
    chip: { minHeight: 40, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: c.cell, alignItems: 'center', justifyContent: 'center' },
    chipOn: { backgroundColor: c.tintFill },
    chipText: { ...type.subheadline, color: c.label },
    chipTextOn: { color: c.onTint, fontWeight: '600' },
    search: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, borderRadius: radius.pill, backgroundColor: c.fillStrong, paddingHorizontal: 12 },
    searchInput: { flex: 1, ...type.body, color: c.label, paddingVertical: 10, outlineStyle: 'none' } as object,
    clear: { width: 18, height: 18, borderRadius: 9, backgroundColor: c.tertiaryLabel, alignItems: 'center', justifyContent: 'center' },
    field: { minHeight: 52, borderRadius: 14, backgroundColor: c.cell, paddingHorizontal: spacing.lg, ...type.body, color: c.label, borderWidth: 1, borderColor: 'transparent' },
    fieldError: { ...type.footnote, color: c.destructive, marginTop: 6, marginHorizontal: spacing.lg },
    fieldHelp: { ...type.footnote, color: c.secondaryLabel, marginTop: 6, marginHorizontal: spacing.lg },
    skeletonGroup: { marginHorizontal: spacing.lg, borderRadius: radius.cell, backgroundColor: c.cell, overflow: 'hidden' },
    skeletonRow: { paddingHorizontal: spacing.lg, paddingVertical: 14, minHeight: sizes.rowTall, justifyContent: 'center' },
    skeletonSep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.separator, marginLeft: spacing.lg, paddingLeft: 0 },
    skeletonBar: { height: 14, borderRadius: 7, backgroundColor: c.fillStrong },
    empty: { alignItems: 'center', paddingHorizontal: spacing.xxl, paddingVertical: 48, gap: 6 },
    emptyTitle: { ...type.title3, color: c.label, textAlign: 'center', marginTop: spacing.sm },
    emptyText: { ...type.subheadline, color: c.secondaryLabel, textAlign: 'center' },
    note: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start', marginHorizontal: spacing.lg, padding: spacing.lg, borderRadius: 18, backgroundColor: c.pill.red.bg },
    noteText: { flex: 1, ...type.subheadline, color: c.label },
  });
}
