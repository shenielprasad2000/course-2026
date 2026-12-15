import { type EntityMeta, type FieldMeta, type FormMode, isLockedValue, isRequired, selectableValues } from '../../../../domain';
import { fieldLabel, labelOf } from '../format';
import { FieldRow, type GroupPosition, Row, Section, SwitchRow } from './List';
import { Pill } from './Primitives';
import { ReferenceRow } from './ReferencePicker';

type Value = string | boolean | undefined;

/** Enum columns get their own section of checkmark rows; everything else sits in one "Details" group. */
export function isChoiceField(field: FieldMeta): boolean {
  return field.kind === 'enum' && !field.references;
}

/** One row per editable column, chosen from the column's type in the entity registry. */
export function DetailField({
  meta, field, mode, value, onChange, error, first, last,
}: GroupPosition & {
  meta: EntityMeta;
  field: FieldMeta;
  mode: FormMode;
  value: Value;
  onChange: (value: string | boolean) => void;
  error?: string;
}) {
  const label = fieldLabel(field.name);
  const required = isRequired(meta, field, mode);

  if (field.references) {
    const id = typeof value === 'string' && value !== '' ? Number(value) : null;
    return (
      <ReferenceRow
        first={first}
        last={last}
        label={label}
        entity={field.references}
        value={id}
        required={required}
        nullable={field.nullable}
        error={error}
        onChange={(next) => onChange(next === null ? '' : String(next))}
      />
    );
  }
  if (field.kind === 'boolean') {
    return <SwitchRow first={first} last={last} label={label} value={value === true} onChange={onChange} />;
  }
  const long = field.kind === 'string' && (field.max ?? 0) >= 1000;
  return (
    <FieldRow
      first={first}
      last={last}
      stacked={long}
      multiline={long}
      label={field.writeOnly ? (mode === 'update' ? 'New password' : 'Password') : label}
      required={required}
      value={typeof value === 'string' ? value : ''}
      onChangeText={onChange}
      error={error}
      secureTextEntry={field.writeOnly === true}
      placeholder={field.writeOnly && mode === 'update' ? 'Leave empty to keep' : field.kind === 'datetime' ? 'YYYY-MM-DDTHH:mm' : undefined}
      keyboardType={field.kind === 'int' ? 'number-pad' : field.kind === 'decimal' ? 'decimal-pad' : field.format === 'email' ? 'email-address' : 'default'}
    />
  );
}

/** A choice between the enum's values, as checkmark rows. A system-only value is shown, never offered. */
export function ChoiceSection({
  meta, field, mode, value, onChange, error,
}: {
  meta: EntityMeta;
  field: FieldMeta;
  mode: FormMode;
  value: Value;
  onChange: (value: string) => void;
  error?: string;
}) {
  const header = fieldLabel(field.name);
  const current = typeof value === 'string' ? value : '';
  if (isLockedValue(field, value)) {
    return (
      <Section header={header} footer="Set by the system; it ends on its own.">
        <Row title="Current" trailing={<Pill value={current} />} accessibilityLabel={`${header}: ${labelOf(current)}, set by the system`} />
      </Section>
    );
  }
  const options = selectableValues(field);
  return (
    <Section header={field.nullable ? `${header} (optional)` : header} error={error}>
      {field.nullable ? <Row title="None" checked={current === ''} onPress={() => onChange('')} /> : null}
      {options.map((option) => (
        <Row key={option} title={labelOf(option)} checked={current === option} onPress={() => onChange(option)} titleTone={error ? 'destructive' : 'default'} />
      ))}
      {options.length === 0 ? <Row title="No values to choose from" titleTone={error ? 'destructive' : 'default'} /> : null}
    </Section>
  );
}
