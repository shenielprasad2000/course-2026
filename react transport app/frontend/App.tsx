import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { UiServicesProvider } from './src/adapters/inbound/ui/AppContext';
import { Loading } from './src/adapters/inbound/ui/components/Primitives';
import { RootNavigator } from './src/adapters/inbound/ui/navigation/RootNavigator';
import { loadConfig } from './src/infrastructure/config';
import { createContainer } from './src/infrastructure/container';

export default function App() {
  const boot = useMemo(() => {
    try {
      return { container: createContainer(loadConfig()), error: null };
    } catch (e) {
      return { container: null, error: e instanceof Error ? e.message : String(e) };
    }
  }, []);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!boot.container) return;
    boot.container.useCases.restoreSession.execute().finally(() => setReady(true));
  }, [boot.container]);

  if (!boot.container) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Configuration problem</Text>
        <Text>{boot.error}</Text>
      </View>
    );
  }
  if (!ready) return <Loading />;

  return (
    <SafeAreaProvider>
      <UiServicesProvider services={{ useCases: boot.container.useCases, deviceId: boot.container.deviceId }}>
        <RootNavigator />
        <StatusBar style="auto" />
      </UiServicesProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  title: { fontSize: 18, fontWeight: '700', marginBottom: 8 },
});
