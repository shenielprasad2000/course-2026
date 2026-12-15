import { CameraView, useCameraPermissions } from 'expo-camera';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  type MovementType, SCAN_ACTIONS, type ScanAction, type ScanResult, can, describeRecord, ENTITIES, formatQuantity, messageOf,
} from '../../../../domain';
import { useServices } from '../AppContext';
import { Button, Card, ChipPicker, ErrorBanner, TextField } from '../components/Primitives';
import { Screen } from '../components/Screen';
import { useSession } from '../hooks/useSession';
import type { MovementPrefill, RootStackParamList } from '../navigation/types';
import { colors, spacing, text } from '../theme';

const ACTION_TO_MOVEMENT: Partial<Record<ScanAction, MovementType>> = {
  receive: 'RECEIPT', dispatch: 'DISPATCH', transfer: 'TRANSFER',
};

export function ScanScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { useCases, deviceId } = useServices();
  const role = useSession()?.role;
  const [permission, requestPermission] = useCameraPermissions();
  const [action, setAction] = useState<ScanAction>('lookup');
  const [manual, setManual] = useState('');
  const [result, setResult] = useState<{ code: string; data: ScanResult } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);

  async function process(code: string, scanType: 'BARCODE' | 'QR') {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError(null);
    try {
      const data = await useCases.recordScan.execute({ scannedCode: code, scanType, action, deviceId });
      setResult({ code, data });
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

  const recognised = result && (result.data.item || result.data.location);
  return (
    <Screen>
      <Text style={text.label}>WHAT ARE YOU DOING?</Text>
      <ChipPicker options={SCAN_ACTIONS} value={action} onChange={(next) => next && setAction(next)} />

      {!result ? (
        <View style={{ marginTop: spacing.lg }}>
          {permission?.granted ? (
            <View style={styles.camera}>
              <CameraView
                style={StyleSheet.absoluteFill}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ['qr', 'ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'code39', 'code93', 'itf14', 'datamatrix', 'pdf417'] }}
                onBarcodeScanned={busy ? undefined : ({ data, type }) => void process(data, type === 'qr' ? 'QR' : 'BARCODE')}
              />
              <View style={styles.reticle} pointerEvents="none" />
            </View>
          ) : (
            <Card>
              <Text style={[text.body, { marginBottom: spacing.md }]}>
                Allow camera access to scan barcodes and QR codes, or type a code below.
              </Text>
              <Button title="Allow camera" onPress={() => void requestPermission()} />
            </Card>
          )}

          <ErrorBanner message={error} />
          <View style={{ marginTop: spacing.lg }}>
            <TextField label="Or enter a code manually" value={manual} onChangeText={setManual} placeholder="SKU barcode or location code" onSubmitEditing={() => void process(manual, 'BARCODE')} />
            <Button title="Look up" variant="secondary" loading={busy} disabled={manual.trim() === ''} onPress={() => void process(manual, 'BARCODE')} />
          </View>
        </View>
      ) : (
        <View style={{ marginTop: spacing.lg }}>
          <Card>
            <Text style={text.muted}>Scanned {result.code}</Text>
            {result.data.item ? (
              <>
                <Text style={[text.title, { marginTop: spacing.sm }]}>{describeRecord(ENTITIES.items, result.data.item)}</Text>
                <Button title="View item" variant="secondary" style={{ marginTop: spacing.md }} onPress={() => navigation.navigate('EntityDetail', { entity: 'items', key: String(result.data.item?.['item_id']) })} />
              </>
            ) : result.data.location ? (
              <Text style={[text.title, { marginTop: spacing.sm }]}>Location {String(result.data.location['code'])}</Text>
            ) : (
              <Text style={[text.body, { marginTop: spacing.sm, color: colors.warning }]}>This code is not recognised. Check it, or add the barcode to an item first.</Text>
            )}
          </Card>

          {recognised ? (
            <View style={{ marginTop: spacing.lg }}>
              <Text style={[text.heading, { marginBottom: spacing.sm }]}>Stock</Text>
              {result.data.stockLevels.length === 0 ? <Text style={text.muted}>No stock recorded.</Text> : null}
              {result.data.stockLevels.map((level) => (
                <Card key={level.stock_level_id} style={{ marginBottom: spacing.sm, padding: spacing.md }}>
                  <Text style={text.body}>{level.item?.name} @ {level.location?.code}</Text>
                  <Text style={text.muted}>
                    On hand {formatQuantity(level.qty_on_hand)} · available {formatQuantity(level.qty_available)} {level.item?.unit_of_measure}
                  </Text>
                </Card>
              ))}
            </View>
          ) : null}

          <View style={{ gap: spacing.md, marginTop: spacing.lg }}>
            {recognised && action !== 'lookup' && action !== 'count' && can(role, 'stock-movements', 'create') ? (
              <Button title={`Record ${ACTION_TO_MOVEMENT[action]?.toLowerCase() ?? 'movement'}`} onPress={() => toMovement(result.data)} />
            ) : null}
            <Button title="Scan another" variant="secondary" onPress={() => { setResult(null); setManual(''); }} />
          </View>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  camera: { height: 280, borderRadius: 12, overflow: 'hidden', backgroundColor: '#000' },
  reticle: { position: 'absolute', top: '25%', left: '15%', right: '15%', bottom: '25%', borderWidth: 2, borderColor: '#fff', borderRadius: 12, opacity: 0.8 },
});
