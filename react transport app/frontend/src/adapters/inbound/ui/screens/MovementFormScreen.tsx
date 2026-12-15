import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import {
  type FieldIssue, type MovementDraft, type MovementType, ValidationFailed, isAppError, messageOf,
} from '../../../../domain';
import { useUseCases } from '../AppContext';
import { FieldRow, Section, SectionFooter } from '../components/List';
import { useOverlay } from '../components/Overlay';
import { ErrorNote, Segmented } from '../components/Primitives';
import { ReferenceRow } from '../components/ReferencePicker';
import { Pad, SheetFrame } from '../components/Screen';
import type { RootStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'MovementForm'>;

const TYPES: ReadonlyArray<{ value: MovementType; label: string }> = [
  { value: 'RECEIPT', label: 'Receive' },
  { value: 'DISPATCH', label: 'Dispatch' },
  { value: 'TRANSFER', label: 'Transfer' },
  { value: 'ADJUSTMENT', label: 'Adjust' },
];

const HINTS: Record<MovementType, string> = {
  RECEIPT: 'Stock arrives into a location.',
  DISPATCH: 'Stock leaves a location, to a customer. Only available stock can leave.',
  TRANSFER: 'Stock moves between two locations.',
  ADJUSTMENT: 'Correct a count: choose exactly one location and give a reason.',
};

/** Records an immutable stock movement; the server updates STOCK_LEVELS atomically. */
export function MovementFormScreen({ route, navigation }: Props) {
  const prefill = route.params?.prefill;
  const { recordStockMovement } = useUseCases();
  const overlay = useOverlay();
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

  const issue = (field: string): string | undefined => issues.find((i) => i.field === field)?.message;
  const showFrom = type !== 'RECEIPT';
  const showTo = type !== 'DISPATCH';

  async function submit() {
    setBusy(true);
    setError(null);
    setIssues([]);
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
      overlay.hud('Movement recorded');
      navigation.goBack();
    } catch (e) {
      if (e instanceof ValidationFailed) {
        setIssues(e.issues);
        setError('Check the fields marked in red.');
      } else if (isAppError(e) && e.code === 'INSUFFICIENT_STOCK') {
        await overlay.notify('Not enough stock', e.message);
      } else setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SheetFrame title="Record movement" onClose={() => navigation.goBack()} onSave={submit} saveLabel="Record movement" saving={busy}>
      <Pad style={{ gap: 0 }}>
        <Segmented options={TYPES} value={type} onChange={setType} label="Movement type" />
      </Pad>
      <SectionFooter text={HINTS[type]} />
      <ErrorNote message={error} />
      <Section>
        <ReferenceRow label="Item" entity="items" value={itemId} onChange={setItemId} required error={issue('item_id')} />
        {showFrom ? <ReferenceRow label="From" entity="locations" value={fromId} onChange={setFromId} required={type !== 'ADJUSTMENT'} nullable={type === 'ADJUSTMENT'} error={issue('from_location_id')} /> : null}
        {showTo ? <ReferenceRow label="To" entity="locations" value={toId} onChange={setToId} required={type !== 'ADJUSTMENT'} nullable={type === 'ADJUSTMENT'} error={issue('to_location_id')} /> : null}
        <FieldRow label="Quantity" required value={quantity} onChangeText={setQuantity} keyboardType="decimal-pad" error={issue('quantity')} />
        {type === 'ADJUSTMENT' ? <FieldRow label="Reason" required value={reason} onChangeText={setReason} placeholder="e.g. DAMAGED" autoCapitalize="characters" error={issue('reason_code')} /> : null}
      </Section>
      {type === 'RECEIPT' || type === 'DISPATCH' ? (
        <Section header="Link (optional)">
          {type === 'RECEIPT' ? <ReferenceRow label="Shipment" entity="inbound-shipments" value={shipmentId} onChange={setShipmentId} nullable error={issue('shipment_id')} /> : null}
          {type === 'DISPATCH' ? <ReferenceRow label="Order" entity="outbound-orders" value={orderId} onChange={setOrderId} nullable error={issue('order_id')} /> : null}
        </Section>
      ) : null}
      <Section>
        <FieldRow label="Notes" stacked multiline value={notes} onChangeText={setNotes} placeholder="Optional" />
      </Section>
    </SheetFrame>
  );
}
