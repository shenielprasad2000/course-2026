import { Children, Fragment, type ReactElement, type ReactNode, cloneElement, isValidElement } from 'react';
import { Pressable, type StyleProp, StyleSheet, Switch, Text, TextInput, type TextInputProps, View, type ViewStyle } from 'react-native';
import { type Palette, type Tone, radius, sizes, spacing, tabular, type, useStyles, useTheme } from '../theme';
import { Icon, type IconName } from './Icon';
import { Badge, Pill } from './Primitives';

/**
 * Inset grouped list (iOS Settings style). A `Section` holds rows; each row knows whether it is the first
 * or last in its group, so the same `Row` also works inside a FlatList (pass `first` / `last` yourself).
 */
export function Section({ header, footer, error, children, style }: { header?: string; footer?: string; error?: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const s = useStyles(makeStyles);
  const c = useTheme();
  const rows = flatten(children);
  return (
    <View style={style}>
      {header ? <SectionHeader text={header} /> : null}
      <View style={s.group}>
        {rows.map((row, index) => cloneElement(row as ReactElement<GroupPosition>, { key: row.key ?? index, first: index === 0, last: index === rows.length - 1 }))}
      </View>
      {error ? <Text style={[s.footer, { color: c.destructive }]} accessibilityLiveRegion="polite">{error}</Text> : null}
      {footer ? <SectionFooter text={footer} /> : null}
    </View>
  );
}

export function SectionHeader({ text }: { text: string }) {
  const s = useStyles(makeStyles);
  return <Text style={s.header} accessibilityRole="header">{text}</Text>;
}

export function SectionFooter({ text }: { text: string }) {
  const s = useStyles(makeStyles);
  return <Text style={s.footer}>{text}</Text>;
}

function flatten(children: ReactNode): ReactElement[] {
  const out: ReactElement[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    if (child.type === Fragment) out.push(...flatten((child.props as { children?: ReactNode }).children));
    else out.push(child);
  });
  return out;
}

export interface GroupPosition {
  first?: boolean;
  last?: boolean;
}

/** Rounded corners at the ends of a group and a hairline between rows. */
export function Cell({ first, last, inset = spacing.lg, children, style }: GroupPosition & { inset?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const s = useStyles(makeStyles);
  return (
    <View style={[s.cell, first && s.cellFirst, last && s.cellLast, style]}>
      {!first ? <View style={[s.separator, { left: inset }]} /> : null}
      {children}
    </View>
  );
}

export interface RowProps extends GroupPosition {
  title: string;
  subtitle?: string;
  titleTone?: 'default' | 'destructive' | 'tint';
  /** Coloured square icon tile on the left. */
  icon?: { name: IconName; color: string };
  /** Anything else on the left (an avatar). */
  leading?: ReactNode;
  /** Status pill on the right. */
  pill?: { value?: unknown; text?: string; tone?: Tone };
  badge?: { count: number; gray?: boolean };
  /** Grey value on the right ("12 free"). */
  detail?: string;
  detailTone?: 'default' | 'destructive' | 'strong';
  trailing?: ReactNode;
  checked?: boolean;
  chevron?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  pillAbove?: boolean;
  /** Problem with this value (forms), shown under the title. */
  error?: string;
}

export function Row(props: RowProps) {
  const {
    title, subtitle, titleTone = 'default', icon, leading, pill, badge, detail, detailTone = 'default', trailing, checked, onPress,
    first, last, accessibilityLabel, accessibilityHint, pillAbove, error,
  } = props;
  const c = useTheme();
  const s = useStyles(makeStyles);
  const label = accessibilityLabel ?? [title, subtitle, error].filter(Boolean).join(', ');
  const chevron = props.chevron ?? (onPress !== undefined && checked === undefined);
  const inset = icon || leading ? spacing.lg + (leading ? 44 : sizes.tile) + spacing.md : spacing.lg;
  const titleColor = titleTone === 'destructive' ? c.destructive : titleTone === 'tint' ? c.tint : c.label;
  const detailColor = detailTone === 'destructive' ? c.destructive : detailTone === 'strong' ? c.label : c.secondaryLabel;

  const body = (
    <View style={[s.row, subtitle ? { minHeight: sizes.rowTall } : null]}>
      {icon ? (
        <View style={[s.tile, { backgroundColor: icon.color }]}>
          <Icon name={icon.name} size={19} color="#fff" strokeWidth={2} />
        </View>
      ) : leading}
      <View style={s.main}>
        {pillAbove && pill ? <View style={{ alignSelf: 'flex-start', marginBottom: 2 }}><Pill {...pill} /></View> : null}
        <Text style={[s.title, { color: error ? c.destructive : titleColor }]}>{title}</Text>
        {subtitle ? <Text style={s.subtitle}>{subtitle}</Text> : null}
        {error ? <Text style={[s.subtitle, { color: c.destructive }]} accessibilityLiveRegion="polite">{error}</Text> : null}
      </View>
      {badge ? <Badge count={badge.count} gray={badge.gray} /> : null}
      {pill && !pillAbove ? <Pill {...pill} /> : null}
      {detail !== undefined ? <Text style={[s.detail, /^[\d.,\s-]+( free)?$/.test(detail) && tabular, { color: detailColor }, detailTone === 'strong' && { fontWeight: '600' }]} numberOfLines={2}>{detail}</Text> : null}
      {trailing}
      {checked ? <Icon name="checkmark" size={20} color={c.tint} strokeWidth={2.4} /> : null}
      {chevron ? <Icon name="chevron-right" size={16} color={c.tertiaryLabel} strokeWidth={2.6} /> : null}
    </View>
  );

  return (
    <Cell first={first} last={last} inset={inset}>
      {onPress ? (
        <Pressable
          onPress={onPress}
          accessibilityRole={checked !== undefined ? 'radio' : 'button'}
          accessibilityState={checked !== undefined ? { checked } : undefined}
          accessibilityLabel={label}
          accessibilityHint={accessibilityHint}
          style={({ pressed }) => [pressed && { backgroundColor: c.cellPressed }, first && s.cellFirst, last && s.cellLast]}
        >
          {body}
        </Pressable>
      ) : (
        // A row holding a control (a switch) must not swallow it into one accessibility element.
        <View accessible={accessibilityLabel !== undefined || trailing === undefined} accessibilityLabel={accessibilityLabel ?? (trailing === undefined ? label : undefined)}>{body}</View>
      )}
    </Cell>
  );
}

/** Form row: label on the left, text input filling the rest. Errors sit under the input. */
export function FieldRow({
  label, required, error, first, last, stacked, ...input
}: GroupPosition & TextInputProps & { label: string; required?: boolean; error?: string; stacked?: boolean }) {
  const c = useTheme();
  const s = useStyles(makeStyles);
  const field = (
    <TextInput
      placeholderTextColor={c.placeholder}
      autoCapitalize="none"
      autoCorrect={false}
      accessibilityLabel={required ? `${label}, required` : label}
      accessibilityHint={error}
      {...input}
      placeholder={input.placeholder ?? (required ? 'Required' : 'Optional')}
      style={[s.input, stacked && s.inputStacked, input.style]}
    />
  );
  return (
    <Cell first={first} last={last}>
      <View style={[s.fieldRow, stacked && s.fieldRowStacked]}>
        <Text style={[s.fieldLabel, stacked && { width: undefined }, error ? { color: c.destructive } : null]} numberOfLines={2}>{label}</Text>
        <View style={{ flex: stacked ? undefined : 1 }}>
          {field}
          {error ? <Text style={s.error} accessibilityLiveRegion="polite">{error}</Text> : null}
        </View>
      </View>
    </Cell>
  );
}

export function SwitchRow({ label, value, onChange, first, last }: GroupPosition & { label: string; value: boolean; onChange: (value: boolean) => void }) {
  const c = useTheme();
  return (
    <Row
      first={first}
      last={last}
      title={label}
      trailing={<Switch value={value} onValueChange={onChange} trackColor={{ true: c.sysGreen, false: c.fillStrong }} accessibilityLabel={label} />}
    />
  );
}

/** Label / value line for detail screens. */
export function InfoRow({ label, value, pill, onPress, first, last, tabularValue }: GroupPosition & {
  label: string; value?: string; pill?: { value?: unknown; tone?: Tone }; onPress?: () => void; tabularValue?: boolean;
}) {
  const s = useStyles(makeStyles);
  return (
    <Row
      first={first}
      last={last}
      title={label}
      onPress={onPress}
      pill={pill}
      trailing={value !== undefined ? <Text style={[s.infoValue, tabularValue && tabular]} numberOfLines={3}>{value}</Text> : undefined}
      accessibilityLabel={`${label}: ${value ?? String(pill?.value ?? '')}`}
    />
  );
}

function makeStyles(c: Palette) {
  return StyleSheet.create({
    group: { marginHorizontal: spacing.lg, borderRadius: radius.cell, overflow: 'hidden', backgroundColor: c.cell },
    header: { ...type.footnote, color: c.secondaryLabel, textTransform: 'uppercase', marginHorizontal: spacing.lg + spacing.lg, marginBottom: 7 },
    footer: { ...type.footnote, color: c.secondaryLabel, marginHorizontal: spacing.lg + spacing.lg, marginTop: 7 },
    cell: { backgroundColor: c.cell },
    cellFirst: { borderTopLeftRadius: radius.cell, borderTopRightRadius: radius.cell },
    cellLast: { borderBottomLeftRadius: radius.cell, borderBottomRightRadius: radius.cell },
    separator: { position: 'absolute', top: 0, right: 0, height: StyleSheet.hairlineWidth, backgroundColor: c.separator, zIndex: 1 },
    row: { flexDirection: 'row', alignItems: 'center', minHeight: sizes.row, paddingHorizontal: spacing.lg, paddingVertical: 10, gap: spacing.md },
    tile: { width: sizes.tile, height: sizes.tile, borderRadius: radius.tile, alignItems: 'center', justifyContent: 'center' },
    main: { flex: 1, minWidth: 0, gap: 2 },
    title: { ...type.body },
    subtitle: { ...type.subheadline, color: c.secondaryLabel },
    detail: { ...type.body, maxWidth: '55%', textAlign: 'right' },
    infoValue: { ...type.body, color: c.secondaryLabel, maxWidth: '62%', textAlign: 'right' },
    fieldRow: { flexDirection: 'row', alignItems: 'flex-start', minHeight: sizes.row, paddingHorizontal: spacing.lg, gap: spacing.md },
    fieldRowStacked: { flexDirection: 'column', alignItems: 'stretch', gap: 0, paddingTop: 10 },
    fieldLabel: { ...type.body, color: c.label, width: 112, paddingVertical: 15 },
    input: { ...type.body, color: c.label, minHeight: sizes.row, paddingVertical: 14, outlineStyle: 'none' } as object,
    inputStacked: { minHeight: 88, textAlignVertical: 'top', paddingTop: 6 } as object,
    error: { ...type.footnote, color: c.destructive, marginTop: -8, marginBottom: 10 },
  });
}
