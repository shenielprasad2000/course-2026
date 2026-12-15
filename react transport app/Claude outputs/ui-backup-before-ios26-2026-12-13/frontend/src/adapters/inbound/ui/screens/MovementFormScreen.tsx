import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Text } from 'react-native';
import {
  type FieldIssue, MOVEMENT_TYPES, type MovementDraft, type MovementType, ValidationFailed, messageOf,
} from '../../../../domain';
import { useUseCases } from '../AppContext';
import { Button, ChipPicker, ErrorBanner, TextField } from '../components/Primitives';
import { ReferencePicker } from '../components/ReferencePicker';
import { Screen } from '../components/Screen';
import type { RootStackParamList } from '../navigation/types';
import { colors, spacing, text } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'MovementForm'>;

const HINTS: Record<MovementType, string> = {
  RECEIPT: 'Stock arrives into a location.',
  DISPATCH: 'Stock leaves a location (to a customer).',
  TRANSFER: 'Stock moves between two locations.',
  ADJUSTMENT: 'Correct a count: choose exactly one location and give a reason.',
};

/** Records an immutable stock movement; the server updates STOCK_LEVELS atomically. */
export function MovementFormScreen({ route, navigation }: Props) {
  const prefill = route.params?.prefill;
  const { recordStockMovement } = useUseCases();
  const [type, setType] = useState<MovementType>(prefill?.movementType ?? 'RECEIPT');
  const [itemId, setItemId] = useState<number | null>(prefill?.itemId ?? null);
  const [fromId, setFromId] = useState<number | null>(prefill?.fromLocationId ?? null);
  const [toId, setToId] = useState<number | null>(prefill?.toLocationId ?? null);
  const [shipmentId, setShipmentId] = useState<number | null>(null);
  const [orderId, setOrderId] = useState<number | null>(null);
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [issues, setIssues] = useState<readonly FieldIssue[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const issue = (field: string): string | undefined => issues.find((i) => i.field === field)?.message;
  const showFrom = type !== 'RECEIPT';
  const showTo = type !== 'DISPATCH';

  async function submit() {
    setBusy(true);
    setError(null);
    setIssues([]);
    setDone(null);
    const parsed = quantity.trim() === '' ? null : Number(quantity.replace(',', '.'));
    const draft: MovementDraft = {
      movementType: type,
      itemId,
      fromLocationId: showFrom ? fromId : null,
      toLocationId: showTo ? toId : null,
      quantity: parsed !== null && Number.isFinite(parsed) ? parsed : null,
      reasonCode: reason.trim() === '' ? null : reason.trim(),
      shipmentId: type === 'RECEIPT' ? shipmentId : null,
      orderId: type === 'DISPATCH' ? orderId : null,
      notes: notes.trim() === '' ? null : notes.trim(),
    };
    try {
      await recordStockMovement.execute(draft);
      setDone('Movement recorded.');
      setQuantity('');
      setNotes('');
      navigation.goBack();
    } catch (e) {
      if (e instanceof ValidationFailed) setIssues(e.issues);
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <ErrorBanner message={error} />
      {done ? <Text style={{ color: colors.success, marginBottom: spacing.md }}>{done}</Text> : null}
      <Text style={text.label}>MOVEMENT TYPE</Text>
      <ChipPicker options={MOVEMENT_TYPES} value={type} onChange={(next) => next && setType(next)} labelOf={(o) => o.toLowerCase()} />
      <Text style={[text.muted, { marginTop: spacing.sm, marginBottom: spacing.lg }]}>{HINTS[type]}</Text>

      <ReferencePicker label="Item" entity="items" value={itemId} onChange={setItemId} required error={issue('item_id')} />
      {showFrom ? <ReferencePicker label="From location" entity="locations" value={fromId} onChange={setFromId} required={type !== 'ADJUSTMENT'} nullable={type === 'ADJUSTMENT'} error={issue('from_location_id')} /> : null}
      {showTo ? <ReferencePicker label="To location" entity="locations" value={toId} onChange={setToId} required={type !== 'ADJUSTMENT'} nullable={type === 'ADJUSTMENT'} error={issue('to_location_id')} /> : null}
      <TextField label="Quantity" required value={quantity} onChangeText={setQuantity} keyboardType="decimal-pad" error={issue('quantity')} />
      {type === 'ADJUSTMENT' ? <TextField label="Reason code" required value={reason} onChangeText={setReason} placeholder="e.g. DAMAGED, COUNT_CORRECTION" error={issue('reason_code')} /> : null}
      {type === 'RECEIPT' ? <ReferencePicker label="Inbound shipment (optional)" entity="inbound-shipments" value={shipmentId} onChange={setShipmentId} nullable error={issue('shipment_id')} /> : null}
      {type === 'DISPATCH' ? <ReferencePicker label="Outbound order (optional)" entity="outbound-orders" value={orderId} onChange={setOrderId} nullable error={issue('order_id')} /> : null}
      <TextField label="Notes" value={notes} onChangeText={setNotes} multiline />
      <Button title="Record movement" onPress={submit} loading={busy} />
    </Screen>
  );
}
