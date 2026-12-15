import type { ReactNode } from 'react';
import {
  ActivityIndicator, Pressable, type StyleProp, StyleSheet, Text, TextInput, type TextInputProps, View, type ViewStyle,
} from 'react-native';
import { colors, spacing, text, toneFor } from '../theme';

export function Button({
  title, onPress, variant = 'primary', disabled, loading, style,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const palette = {
    primary: { bg: colors.primary, fg: '#fff', border: colors.primary },
    secondary: { bg: colors.surface, fg: colors.primary, border: colors.border },
    danger: { bg: colors.surface, fg: colors.danger, border: colors.danger },
  }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button, { backgroundColor: palette.bg, borderColor: palette.border, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 }, style,
      ]}
    >
      {loading ? <ActivityIndicator color={palette.fg} /> : <Text style={[styles.buttonText, { color: palette.fg }]}>{title}</Text>}
    </Pressable>
  );
}

export function Card({ children, onPress, style }: { children: ReactNode; onPress?: () => void; style?: StyleProp<ViewStyle> }) {
  if (onPress) {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }, style]}>
        {children}
      </Pressable>
    );
  }
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Badge({ value }: { value: string }) {
  const tone = toneFor(value);
  return (
    <View style={[styles.badge, { borderColor: tone }]}>
      <Text style={[styles.badgeText, { color: tone }]}>{value.replace(/_/g, ' ')}</Text>
    </View>
  );
}

export function TextField({
  label, error, required, ...input
}: TextInputProps & { label?: string; error?: string; required?: boolean }) {
  return (
    <View style={styles.field}>
      {label ? (
        <Text style={text.label}>
          {label}
          {required ? ' *' : ''}
        </Text>
      ) : null}
      <TextInput
        placeholderTextColor={colors.muted}
        autoCapitalize="none"
        autoCorrect={false}
        {...input}
        style={[styles.input, error ? { borderColor: colors.danger } : null, input.style]}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

export function Loading() {
  return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={colors.primary} />
    </View>
  );
}

export function ErrorView({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View style={styles.center}>
      <Text style={[text.body, { color: colors.danger, textAlign: 'center', marginBottom: spacing.md }]}>{message}</Text>
      {onRetry ? <Button title="Try again" variant="secondary" onPress={onRetry} /> : null}
    </View>
  );
}

export function EmptyView({ message }: { message: string }) {
  return (
    <View style={styles.center}>
      <Text style={[text.muted, { textAlign: 'center' }]}>{message}</Text>
    </View>
  );
}

export function ErrorBanner({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <View style={styles.banner}>
      <Text style={{ color: colors.danger, fontSize: 14 }}>{message}</Text>
    </View>
  );
}

/** Single-choice chips: enum fields, filters, scan actions. */
export function ChipPicker<T extends string>({
  options, value, onChange, allowClear, labelOf,
}: {
  options: readonly T[];
  value: T | '' | null | undefined;
  onChange: (value: T | '') => void;
  allowClear?: boolean;
  labelOf?: (option: T) => string;
}) {
  return (
    <View style={styles.chips}>
      {options.map((option) => {
        const selected = option === value;
        return (
          <Pressable
            key={option}
            onPress={() => onChange(selected && allowClear ? '' : option)}
            style={[styles.chip, selected && { backgroundColor: colors.primary, borderColor: colors.primary }]}
          >
            <Text style={{ color: selected ? '#fff' : colors.text, fontSize: 14 }}>{(labelOf ?? ((o: T) => o.replace(/_/g, ' ')))(option)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 46, borderRadius: 10, borderWidth: 1, paddingHorizontal: spacing.lg, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 16, fontWeight: '600' },
  card: { backgroundColor: colors.surface, borderRadius: 12, padding: spacing.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  badge: { borderWidth: 1, borderRadius: 999, paddingHorizontal: spacing.sm, paddingVertical: 2, alignSelf: 'flex-start' },
  badgeText: { fontSize: 12, fontWeight: '600', textTransform: 'capitalize' },
  field: { marginBottom: spacing.lg },
  input: {
    marginTop: spacing.xs, minHeight: 46, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: spacing.md,
    backgroundColor: colors.surface, color: colors.text, fontSize: 16,
  },
  error: { color: colors.danger, fontSize: 13, marginTop: spacing.xs },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  banner: { backgroundColor: '#FDECEA', borderRadius: 10, padding: spacing.md, marginBottom: spacing.lg },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs },
  chip: { borderWidth: 1, borderColor: colors.border, borderRadius: 999, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, backgroundColor: colors.surface },
});
