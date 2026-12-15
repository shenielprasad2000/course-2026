import { useState } from 'react';
import { Switch, Text, View } from 'react-native';
import {
  type EntityMeta, type FieldMeta, type FormMode, type FormValues, humanize, isLockedValue, isRequired, selectableValues,
} from '../../../../domain';
import { colors, text } from '../theme';
import { Badge, ChipPicker, TextField } from './Primitives';
import { ReferencePicker } from './ReferencePicker';

/** One input per editable column, chosen from the column's type in the entity registry. */
export function FieldInput({
  meta, field, mode, value, onChange, error,
}: {
  meta: EntityMeta;
  field: FieldMeta;
  mode: FormMode;
  value: string | boolean | undefined;
  onChange: (value: string | boolean) => void;
  error?: string;
}) {
  const label = humanize(field.references ? field.name.replace(/_id$/, '') : field.name);
  const required = isRequired(meta, field, mode);

  if (field.references) {
    const id = typeof value === 'string' && value !== '' ? Number(value) : null;
    return (
      <ReferencePicker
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
  switch (field.kind) {
    case 'boolean':
      return (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <Text style={text.body}>{label}</Text>
          <Switch value={value === true} onValueChange={onChange} trackColor={{ true: colors.primary }} />
        </View>
      );
    case 'enum': {
      // A value only the system assigns (a vehicle that is `in_use`) is shown, never offered.
      const locked = isLockedValue(field, value);
      return (
        <View style={{ marginBottom: 16 }}>
          <Text style={text.label}>
            {label}
            {required ? ' *' : ''}
          </Text>
          {locked ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Badge value={String(value)} />
              <Text style={text.muted}>Set by the system; it ends on its own.</Text>
            </View>
          ) : (
            <ChipPicker
              options={selectableValues(field)}
              value={typeof value === 'string' ? value : ''}
              allowClear={field.nullable === true}
              onChange={onChange}
            />
          )}
          {error ? <Text style={{ color: colors.danger, fontSize: 13, marginTop: 4 }}>{error}</Text> : null}
        </View>
      );
    }
    default:
      return (
        <TextField
          label={field.writeOnly ? (mode === 'update' ? 'New password (leave empty to keep)' : 'Password') : label}
          required={required}
          value={typeof value === 'string' ? value : ''}
          onChangeText={onChange}
          error={error}
          secureTextEntry={field.writeOnly === true}
          keyboardType={field.kind === 'int' ? 'number-pad' : field.kind === 'decimal' ? 'decimal-pad' : field.format === 'email' ? 'email-address' : 'default'}
          placeholder={field.kind === 'datetime' ? 'YYYY-MM-DDTHH:mm' : undefined}
          multiline={field.kind === 'string' && (field.max ?? 0) >= 1000}
        />
      );
  }
}

/** Generic form for any entity. The parent owns submission; this owns the values. */
export function useFormValues(initial: FormValues) {
  const [values, setValues] = useState<FormValues>(initial);
  return {
    values,
    set: (name: string, value: string | boolean) => setValues((previous) => ({ ...previous, [name]: value })),
  };
}
