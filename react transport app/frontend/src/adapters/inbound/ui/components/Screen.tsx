import { useNavigation } from '@react-navigation/native';
import type { ReactElement, ReactNode } from 'react';
import {
  KeyboardAvoidingView, Platform, RefreshControl, ScrollView, type StyleProp, StyleSheet, Text, View, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type Palette, sizes, spacing, type, useStyles, useTheme } from '../theme';
import { BarButton } from './Primitives';

/**
 * Navigation bar. Top-level tabs use a large title; pushed screens an inline title with a glass back button.
 */
export function NavBar({ title, large, leading, trailing, topInset }: {
  title: string; large?: boolean; leading?: ReactNode; trailing?: ReactNode; topInset?: number;
}) {
  const s = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.nav, { paddingTop: (topInset ?? insets.top) + 4 }]}>
      <View style={s.bar}>
        <View style={s.side}>{leading}</View>
        {!large ? <Text style={s.inlineTitle} numberOfLines={1} accessibilityRole="header">{title}</Text> : <View style={{ flex: 1 }} />}
        <View style={[s.side, { justifyContent: 'flex-end' }]}>{trailing}</View>
      </View>
      {large ? <Text style={s.largeTitle} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit>{title}</Text> : null}
    </View>
  );
}

/** Glass back button for pushed screens. */
export function BackButton() {
  const navigation = useNavigation();
  if (!navigation.canGoBack()) return null;
  return <BarButton icon="chevron-left" label="Back" onPress={() => navigation.goBack()} />;
}

/** Room at the bottom so content clears the floating tab bar (tabs) or the home indicator. */
export function useBottomSpace(tabs: boolean): number {
  const insets = useSafeAreaInsets();
  return tabs ? sizes.tabBar + Math.max(insets.bottom, 12) + 28 : insets.bottom + spacing.xl;
}

interface FrameProps {
  title: string;
  large?: boolean;
  leading?: ReactNode;
  trailing?: ReactNode;
  /** A tab's root screen: large title, room for the tab bar. */
  tab?: boolean;
}

/** Nav bar + any content (use with FlatList). */
export function ScreenFrame({ title, large, leading, trailing, tab, children }: FrameProps & { children: ReactNode }) {
  const s = useStyles(makeStyles);
  return (
    <KeyboardAvoidingView style={s.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <NavBar title={title} large={large ?? tab} leading={leading ?? (tab ? undefined : <BackButton />)} trailing={trailing} />
      <View style={s.body}>{children}</View>
    </KeyboardAvoidingView>
  );
}

/** Nav bar + scrolling column of sections. */
export function Screen({
  children, refreshing, onRefresh, contentStyle, ...frame
}: FrameProps & { children: ReactNode; refreshing?: boolean; onRefresh?: () => void; contentStyle?: StyleProp<ViewStyle> }) {
  const s = useStyles(makeStyles);
  const c = useTheme();
  const bottom = useBottomSpace(frame.tab === true);
  const refresh: ReactElement<typeof RefreshControl> | undefined = onRefresh
    ? <RefreshControl refreshing={refreshing === true} onRefresh={onRefresh} tintColor={c.secondaryLabel} />
    : undefined;
  return (
    <ScreenFrame {...frame}>
      <ScrollView
        contentContainerStyle={[s.content, { paddingBottom: bottom }, contentStyle]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={refresh}
      >
        {children}
      </ScrollView>
    </ScreenFrame>
  );
}

/**
 * Sheet toolbar (forms): close on the left, title in the middle, prominent checkmark to save on the right.
 * Shown as a native page sheet on iOS; full screen elsewhere.
 */
export function SheetFrame({
  title, onClose, onSave, saveLabel, saving, saveDisabled, children,
}: {
  title: string; onClose: () => void; onSave?: () => void; saveLabel?: string; saving?: boolean; saveDisabled?: boolean; children: ReactNode;
}) {
  const s = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const sheet = Platform.OS === 'ios';
  return (
    <KeyboardAvoidingView style={s.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {sheet ? <View style={s.grabber} /> : null}
      <NavBar
        title={title}
        topInset={sheet ? 4 : insets.top}
        leading={<BarButton icon="xmark" label="Cancel" onPress={onClose} />}
        trailing={onSave ? <BarButton icon="checkmark" prominent label={saveLabel ?? 'Save'} onPress={onSave} loading={saving} disabled={saveDisabled} /> : undefined}
      />
      <ScrollView contentContainerStyle={[s.content, { paddingBottom: insets.bottom + spacing.xxl }]} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** Horizontal padding for content that is not a list section (buttons, search, segmented control). */
export function Pad({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ paddingHorizontal: spacing.lg }, style]}>{children}</View>;
}

function makeStyles(c: Palette) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: c.background },
    body: { flex: 1, width: '100%', maxWidth: sizes.column, alignSelf: 'center' },
    nav: { backgroundColor: c.background, width: '100%', maxWidth: sizes.column, alignSelf: 'center', zIndex: 2 },
    bar: { flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: spacing.lg, gap: spacing.sm },
    side: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minWidth: sizes.barButton },
    inlineTitle: { ...type.headline, color: c.label, flex: 1, textAlign: 'center' },
    largeTitle: { ...type.largeTitle, color: c.label, paddingHorizontal: spacing.lg + 4, paddingBottom: spacing.sm },
    content: { paddingTop: spacing.xs, gap: 22, width: '100%', maxWidth: sizes.column, alignSelf: 'center' },
    grabber: { alignSelf: 'center', width: 36, height: 5, borderRadius: 3, backgroundColor: c.fillStrong, marginTop: 6 },
  });
}
