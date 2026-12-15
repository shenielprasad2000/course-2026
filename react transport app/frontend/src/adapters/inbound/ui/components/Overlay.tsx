import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type Palette, radius, shadow, sizes, spacing, type, useStyles, useTheme } from '../theme';
import { Icon } from './Icon';
import { Glass } from './Primitives';

/**
 * iOS-style alert dialogs and the short "Saved" HUD.
 * Drawn by the app (not `Alert.alert`) so they look like the mockup and also work on the web build.
 */
interface DialogSpec {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  /** No cancel button: a plain notice with OK. */
  notice?: boolean;
}

interface Overlay {
  confirm(spec: Omit<DialogSpec, 'notice'>): Promise<boolean>;
  notify(title: string, message?: string): Promise<void>;
  hud(text: string): void;
}

const Context = createContext<Overlay | null>(null);

export function useOverlay(): Overlay {
  const value = useContext(Context);
  if (!value) throw new Error('OverlayProvider is missing');
  return value;
}

export function OverlayProvider({ children }: { children: ReactNode }) {
  const [dialog, setDialog] = useState<(DialogSpec & { resolve: (ok: boolean) => void }) | null>(null);
  const [hudText, setHudText] = useState<string | null>(null);
  const hudTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const api = useMemo<Overlay>(() => ({
    confirm: (spec) => new Promise<boolean>((resolve) => setDialog({ ...spec, resolve })),
    notify: (title, message) => new Promise<void>((resolve) => setDialog({ title, message, notice: true, resolve: () => resolve() })),
    hud: (text) => {
      if (hudTimer.current) clearTimeout(hudTimer.current);
      setHudText(text);
      AccessibilityInfo.announceForAccessibility(text);
      hudTimer.current = setTimeout(() => setHudText(null), 1900);
    },
  }), []);

  useEffect(() => () => {
    if (hudTimer.current) clearTimeout(hudTimer.current);
  }, []);

  const close = useCallback((ok: boolean) => {
    setDialog((current) => {
      current?.resolve(ok);
      return null;
    });
  }, []);

  return (
    <Context.Provider value={api}>
      {children}
      {hudText ? <Hud text={hudText} /> : null}
      <Modal visible={dialog !== null} transparent animationType="fade" onRequestClose={() => close(false)} statusBarTranslucent>
        {dialog ? <Dialog spec={dialog} onClose={close} /> : null}
      </Modal>
    </Context.Provider>
  );
}

function Dialog({ spec, onClose }: { spec: DialogSpec; onClose: (ok: boolean) => void }) {
  const c = useTheme();
  const s = useStyles(makeStyles);
  const confirmBg = spec.destructive ? c.destructive : c.tintFill;
  return (
    <View style={s.scrim}>
      <View style={s.alert} accessibilityRole="alert" accessibilityViewIsModal>
        <Text style={s.title}>{spec.title}</Text>
        {spec.message ? <Text style={s.message}>{spec.message}</Text> : null}
        <View style={[s.actions, spec.notice && { flexDirection: 'column' }]}>
          {!spec.notice ? (
            <Pressable accessibilityRole="button" onPress={() => onClose(false)} style={({ pressed }) => [s.action, { backgroundColor: c.fillStrong }, pressed && { opacity: 0.7 }]}>
              <Text style={[s.actionText, { color: c.label }]}>{spec.cancelLabel ?? 'Cancel'}</Text>
            </Pressable>
          ) : null}
          <Pressable accessibilityRole="button" onPress={() => onClose(true)} style={({ pressed }) => [s.action, { backgroundColor: confirmBg }, pressed && { opacity: 0.8 }]}>
            <Text style={[s.actionText, { color: '#fff' }]}>{spec.notice ? 'OK' : spec.confirmLabel ?? 'OK'}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function Hud({ text }: { text: string }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(fade, { toValue: 1, duration: 160, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [fade, text]);
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={[styles.hudWrap, { bottom: sizes.tabBar + Math.max(insets.bottom, 12) + 24, opacity: fade }]}
    >
      <Glass contentStyle={styles.hud}>
        <Icon name="circle-check" size={22} color={c.sysGreen} strokeWidth={2} />
        <Text style={[type.headline, { color: c.label }]}>{text}</Text>
      </Glass>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  hudWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 50 },
  hud: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: 20, paddingVertical: 12 },
});

function makeStyles(c: Palette) {
  return StyleSheet.create({
    scrim: { flex: 1, backgroundColor: c.scrim, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
    alert: {
      width: '100%', maxWidth: 320, borderRadius: radius.sheet, backgroundColor: c.dark ? '#2C2C2E' : '#FFFFFF',
      paddingTop: 22, paddingHorizontal: 20, paddingBottom: 16, ...(shadow(c, 2) as object),
    },
    title: { ...type.headline, color: c.label, textAlign: 'center' },
    message: { ...type.subheadline, color: c.label, textAlign: 'center', marginTop: 6 },
    actions: { flexDirection: 'row', gap: 10, marginTop: 20 },
    action: { flex: 1, minHeight: 48, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
    actionText: { ...type.body, fontWeight: '600' },
  });
}
