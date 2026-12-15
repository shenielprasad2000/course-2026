import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import {
  ENTITIES, type EntityRecord, type FieldIssue, type FormMode, type FormValues, ValidationFailed, defaultFormValues, editableFields,
  formValuesFrom, messageOf, recordKey,
} from '../../../../domain';
import { useUseCases } from '../AppContext';
import { FieldInput } from '../components/EntityForm';
import { Button, ErrorBanner, ErrorView, Loading } from '../components/Primitives';
import { Screen } from '../components/Screen';
import { useLoad } from '../hooks/useLoad';
import type { RootStackParamList } from '../navigation/types';
import { text } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'EntityForm'>;

/** Create / edit form for any entity. Fields, types and rules come from the entity registry. */
export function EntityFormScreen({ route, navigation }: Props) {
  const { entity, key, defaults } = route.params;
  const meta = ENTITIES[entity];
  const mode: FormMode = key ? 'update' : 'create';
  const { getEntity } = useUseCases();
  const { data: initial, error, loading, reload } = useLoad(
    () => getEntity.execute({ entity, key: key ?? '' }),
    [entity, key],
    { skip: mode === 'create' },
  );

  useEffect(() => {
    navigation.setOptions({ title: `${mode === 'create' ? 'New' : 'Edit'} ${meta.label.toLowerCase()}` });
  }, [navigation, meta.label, mode]);

  if (mode === 'update') {
    if (error && !initial) return <ErrorView message={error} onRetry={reload} />;
    if (!initial) return loading ? <Loading /> : null;
  }
  return <FormBody entity={entity} mode={mode} recordKeyValue={key} initial={initial} defaults={defaults} navigation={navigation} />;
}

function FormBody({
  entity, mode, recordKeyValue, initial, defaults, navigation,
}: {
  entity: Props['route']['params']['entity'];
  mode: FormMode;
  recordKeyValue: string | undefined;
  initial: EntityRecord | undefined;
  defaults: Record<string, string> | undefined;
  navigation: Props['navigation'];
}) {
  const meta = ENTITIES[entity];
  const { createEntity, updateEntity } = useUseCases();
  const [values, setValues] = useState<FormValues>(() => (initial ? formValuesFrom(meta, initial) : { ...defaultFormValues(meta), ...defaults }));
  const [issues, setIssues] = useState<readonly FieldIssue[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    setIssues([]);
    try {
      if (mode === 'create') {
        const created = await createEntity.execute({ entity, values });
        navigation.replace('EntityDetail', { entity, key: recordKey(meta, created) });
      } else if (initial) {
        await updateEntity.execute({ entity, key: recordKeyValue ?? recordKey(meta, initial), values, initial });
        navigation.goBack();
      }
    } catch (e) {
      if (e instanceof ValidationFailed && e.issues.length > 0) {
        setIssues(e.issues);
        const unmatched = e.issues.filter((i) => !meta.fields.some((f) => f.name === i.field));
        if (unmatched.length > 0) setError(unmatched.map((i) => `${i.field} ${i.message}`).join('; '));
      } else setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  const fields = editableFields(meta, mode);
  return (
    <Screen>
      <ErrorBanner message={error} />
      {fields.length === 0 ? <Text style={text.muted}>There is nothing to edit.</Text> : null}
      {fields.map((field) => (
        <FieldInput
          key={field.name}
          meta={meta}
          field={field}
          mode={mode}
          value={values[field.name] ?? undefined}
          error={issues.find((i) => i.field === field.name)?.message}
          onChange={(next) => setValues((previous) => ({ ...previous, [field.name]: next }))}
        />
      ))}
      <Button title={mode === 'create' ? 'Create' : 'Save changes'} onPress={submit} loading={busy} />
    </Screen>
  );
}
