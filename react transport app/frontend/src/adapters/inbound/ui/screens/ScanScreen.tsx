import { CameraView, useCameraPermissions } from 'expo-camera';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  ENTITIES, type MovementType, SCAN_ACTIONS, type ScanAction, type ScanResult, can, describeRecord, formatQuantity, messageOf,
} from '../../../../domain';
import { useServices } from '../AppContext';
import { Row, Section } from '../components/List';
import { BarButton, Button, Chips, EmptyState, ErrorNote, TextField } from '../components/Primitives';
import { Pad, Screen } from '../components/Screen';
import { useSession } from '../hooks/useSession';
import type { MovementPrefill, RootStackParamList } from '../navigation/types';
import { type Palette, spacing, type, useStyles } from '../theme';

const ACTION_LABEL: Record<ScanAction, string> = { lookup: 'Look up', receive: 'Receive', dispatch: 'Dispatch', transfer: 'Transfer', count: 'Count' };
const ACTION_TO_MOVEMENT: Partial<Record<ScanAction, MovementType>> = { receive: 'RECEIPT', dispatch: 'DISPATCH', transfer: 'TRANSFER' };
const MOVEMENT_BUTTON: Partial<Record<ScanAction, string>> = { receive: 'Record receipt', dispatch: 'Record dispatch', transfer: 'Record transfer' };

export function ScanScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const focused = useIsFocused();
  const { useCases, deviceId } = useServices();
  const s = useStyles(makeStyles);
  const role = useSession()?.role;
  const [permission, requestPermission] = useCameraPermissions();
  const [action, setAction] = useState<ScanAction>('lookup');
  const [manual, setManual] = useState('');
  const [torch, setTorch] = useState(false);
  const [result, setResult] = useState<{ code: string; data: ScanResult } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);

  async function process(code: string, scanType: 'BARCODE' | 'QR') {
    const trimmed = code.trim();
    if (locked.current || trimmed === '') return;
    locked.current = true;
    setBusy(true);
    setError(null);
    try {
      const data = await useCases.recordScan.execute({ scannedCode: trimmed, scanType, action, deviceId });
      setResult({ code: trimmed, data });
      setTorch(false);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
      locked.current = false;
    }
  }

  function toMovement(data: ScanResult) {
    const itemId = data.item ? Number(data.item['item_id']) : undefined;
    const locationId = data.location ? Number(data.location['location_id']) : undefined;
    const movementType = ACTION_TO_MOVEMENT[action] ?? 'RECEIPT';
    const prefill: MovementPrefill = {
      movementType,
      itemId,
      ...(movementType === 'RECEIPT' ? { toLocationId: locationId } : { fromLocationId: locationId ?? data.stockLevels[0]?.location_id }),
    };
    navigation.navigate('MovementForm', { prefill });
  }

  function reset() {
    setResult(null);
    setManual('');
    setError(null);
  }

  const cameraOn = permission?.granted === true && !result && focused;
  const recognised = result && (result.data.item || result.data.location);

  return (
    <Screen
      tab
      title="Scan"
      trailing={cameraOn ? <BarButton icon="flashlight" label={torch ? 'Turn torch off' : 'Turn torch on'} prominent={torch} onPress={() => setTorch((t) => !t)} /> : undefined}
    >
      <Chips options={SCAN_ACTIONS} value={action} onChange={(next) => next && setAction(next)} label="What are you doing?" labelOf={(a) => ACTION_LABEL[a]} />

      {!result ? (
        <>
          {permission?.granted ? (
            <View style={s.camera}>
              {cameraOn ? (
                <CameraView
                  style={StyleSheet.absoluteFill}
                  facing="back"
                  enableTorch={torch}
                  barcodeScannerSettings={{ barcodeTypes: ['qr', 'ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'code39', 'code93', 'itf14', 'datamatrix', 'pdf417'] }}
                  onBarcodeScanned={busy ? undefined : ({ data, type: kind }) => void process(data, kind === 'qr' ? 'QR' : 'BARCODE')}
                />
              ) : null}
              <View style={s.reticle} pointerEvents="none" />
              <Text style={s.hint} pointerEvents="none">{busy ? 'Looking up…' : 'Point at a barcode or QR code'}</Text>
            </View>
          ) : (
            <View style={s.camera} accessibilityRole="summary">
              <Text style={s.cameraTitle}>Camera is off</Text>
              <Text style={s.cameraText}>Allow camera access to scan barcodes and QR codes, or type a code below.</Text>
              <Button title="Allow camera" size="md" onPress={() => void requestPermission()} style={{ alignSelf: 'center', marginTop: spacing.md }} />
            </View>
          )}

          <ErrorNote message={error} />
          <Pad style={{ gap: 10 }}>
            <TextField
              label="Code"
              placeholder="Or type a SKU barcode or location code"
              value={manual}
              onChangeText={setManual}
              returnKeyType="search"
              onSubmitEditing={() => void process(manual, 'BARCODE')}
            />
            <Button title="Look up" variant="gray" size="lg" block loading={busy} disabled={manual.trim() === ''} onPress={() => void process(manual, 'BARCODE')} />
          </Pad>
        </>
      ) : recognised ? (
        <>
          <Section header="Result">
            {result.data.item ? (
              <Row
                title={describeRecord(ENTITIES.items, result.data.item)}
                subtitle={`Scanned ${result.code}`}
                pill={{ text: ACTION_LABEL[action], tone: 'blue' }}
                onPress={can(role, 'items', 'read') ? () => navigation.navigate('EntityDetail', { entity: 'items', key: String(result.data.item?.['item_id']) }) : undefined}
              />
            ) : (
              <Row title={`Location ${String(result.data.location?.['code'] ?? '')}`} subtitle={`Scanned ${result.code}`} pill={{ text: ACTION_LABEL[action], tone: 'blue' }} />
            )}
            {result.data.stockLevels.map((level) => (
              <Row
                key={level.stock_level_id}
                title={result.data.item ? `Location ${level.location?.code ?? level.location_id}` : level.item?.name ?? `Item #${level.item_id}`}
                subtitle={`${formatQuantity(level.qty_on_hand)} on hand · ${formatQuantity(level.qty_reserved)} reserved`}
                detail={`${formatQuantity(level.qty_available)} free`}
                detailTone={level.qty_available <= 0 ? 'destructive' : 'strong'}
              />
            ))}
            {result.data.stockLevels.length === 0 ? <Row title="No stock recorded" subtitle="Nothing is on hand for this code yet." /> : null}
          </Section>
          <Pad style={{ gap: 10 }}>
            {MOVEMENT_BUTTON[action] && can(role, 'stock-movements', 'create') ? (
              <Button title={MOVEMENT_BUTTON[action] as string} size="lg" block onPress={() => toMovement(result.data)} />
            ) : null}
            <Button title="Scan another" icon="camera" variant="gray" size="lg" block onPress={reset} />
          </Pad>
        </>
      ) : (
        <>
          <EmptyState icon="search-x" title="Unknown code" message={`Nothing matches ${result.code}. Check the label, or add the barcode to an item first.`} />
          <Pad><Button title="Scan another" icon="camera" variant="gray" size="lg" block onPress={reset} /></Pad>
        </>
      )}
    </Screen>
  );
}

function makeStyles(_c: Palette) {
  return StyleSheet.create({
    camera: {
      height: 240, marginHorizontal: spacing.lg, borderRadius: 26, backgroundColor: '#0C0C0E', overflow: 'hidden',
      alignItems: 'center', justifyContent: 'center', padding: spacing.xl,
    },
    reticle: { width: 190, height: 120, borderWidth: 2, borderColor: 'rgba(255,255,255,0.9)', borderRadius: 18 },
    hint: { position: 'absolute', bottom: 14, ...type.footnote, color: 'rgba(255,255,255,0.8)' },
    cameraTitle: { ...type.headline, color: '#fff', textAlign: 'center' },
    cameraText: { ...type.subheadline, color: 'rgba(255,255,255,0.75)', textAlign: 'center', marginTop: 4 },
  });
}
