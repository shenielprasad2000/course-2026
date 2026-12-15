import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import {
  ENTITIES, type EntityRecord, type FieldIssue, type FormMode, type FormValues, ValidationFailed, defaultFormValues, editableFields,
  formValuesFrom, isAppError, messageOf, recordKey,
} from '../../../../domain';
import { useUseCases } from '../AppContext';
import { ChoiceSection, DetailField, isChoiceField } from '../components/EntityForm';
import { Section } from '../components/List';
import { useOverlay } from '../components/Overlay';
import { EmptyState, ErrorNote, ErrorView, Loading } from '../components/Primitives';
import { SheetFrame } from '../components/Screen';
import { fieldLabel } from '../format';
import { useLoad } from '../hooks/useLoad';
import type { RootStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'EntityForm'>;

/** Create / edit sheet for any entity. Fields, types and rules come from the entity registry. */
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
  const title = `${mode === 'create' ? 'New' : 'Edit'} ${meta.label.toLowerCase()}`;

  if (mode === 'update' && !initial) {
    return (
      <SheetFrame title={title} onClose={() => navigation.goBack()}>
        {error ? <ErrorView message={error} onRetry={reload} /> : loading ? <Loading /> : null}
      </SheetFrame>
    );
  }
  return <FormBody title={title} entity={entity} mode={mode} recordKeyValue={key} initial={initial} defaults={defaults} navigation={navigation} />;
}

function FormBody({
  title, entity, mode, recordKeyValue, initial, defaults, navigation,
}: {
  title: string;
  entity: Props['route']['params']['entity'];
  mode: FormMode;
  recordKeyValue: string | undefined;
  initial: EntityRecord | undefined;
  defaults: Record<string, string> | undefined;
  navigation: Props['navigation'];
}) {
  const meta = ENTITIES[entity];
  const { createEntity, updateEntity } = useUseCases();
  const overlay = useOverlay();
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
        overlay.hud('Saved');
        navigation.replace('EntityDetail', { entity, key: recordKey(meta, created) });
      } else if (initial) {
        await updateEntity.execute({ entity, key: recordKeyValue ?? recordKey(meta, initial), values, initial });
        overlay.hud('Saved');
        navigation.goBack();
      }
    } catch (e) {
      if (e instanceof ValidationFailed && e.issues.length > 0) {
        setIssues(e.issues);
        const unmatched = e.issues.filter((i) => !meta.fields.some((f) => f.name === i.field));
        setError(unmatched.length > 0 ? unmatched.map((i) => `${fieldLabel(i.field)} ${i.message}`).join('; ') : 'Check the fields marked in red.');
      } else if (isAppError(e) && e.code === 'INSUFFICIENT_STOCK') {
        // Starting to pick an order that cannot be covered: say why, as a dialog (mockup), and keep the sheet open.
        await overlay.notify('Not enough stock', e.message);
      } else setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  const fields = editableFields(meta, mode);
  const details = fields.filter((f) => !isChoiceField(f));
  const choices = fields.filter(isChoiceField);
  const issue = (name: string) => issues.find((i) => i.field === name)?.message;
  const set = (name: string) => (next: string | boolean) => setValues((previous) => ({ ...previous, [name]: next }));

  return (
    <SheetFrame title={title} onClose={() => navigation.goBack()} onSave={submit} saveLabel={mode === 'create' ? 'Create' : 'Save changes'} saving={busy} saveDisabled={fields.length === 0}>
      <ErrorNote message={error} />
      {fields.length === 0 ? <EmptyState icon="lock" title="Nothing to edit" message="Every field here is set by the system." /> : null}
      {details.length > 0 ? (
        <Section header="Details">
          {details.map((field) => (
            <DetailField key={field.name} meta={meta} field={field} mode={mode} value={values[field.name] ?? undefined} error={issue(field.name)} onChange={set(field.name)} />
          ))}
        </Section>
      ) : null}
      {choices.map((field) => (
        <ChoiceSection key={field.name} meta={meta} field={field} mode={mode} value={values[field.name] ?? undefined} error={issue(field.name)} onChange={set(field.name)} />
      ))}
    </SheetFrame>
  );
}
