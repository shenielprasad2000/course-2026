import { useState } from 'react';
import { Text, View } from 'react-native';
import { type FieldIssue, ValidationFailed, isAppError, messageOf } from '../../../../domain';
import { useUseCases } from '../AppContext';
import { Button, ErrorBanner, TextField } from '../components/Primitives';
import { Screen } from '../components/Screen';
import { colors, spacing, text } from '../theme';

export function LoginScreen() {
  const { signIn } = useUseCases();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [issues, setIssues] = useState<readonly FieldIssue[]>([]);

  const issueFor = (field: string): string | undefined => issues.find((i) => i.field === field)?.message;

  async function submit() {
    setBusy(true);
    setError(null);
    setIssues([]);
    try {
      await signIn.execute({ email, password });
      // The session store changes, and the navigator swaps to the signed-in screens.
    } catch (e) {
      if (e instanceof ValidationFailed) setIssues(e.issues);
      else setError(isAppError(e) ? e.message : messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <View style={{ marginTop: spacing.xl * 2, marginBottom: spacing.xl }}>
        <Text style={[text.title, { color: colors.primary }]}>AXS Inventory</Text>
        <Text style={text.muted}>AXS Transportation Logistics</Text>
      </View>
      <ErrorBanner message={error} />
      <TextField label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" textContentType="username" autoComplete="email" error={issueFor('email')} />
      <TextField label="Password" value={password} onChangeText={setPassword} secureTextEntry textContentType="password" autoComplete="password" error={issueFor('password')} onSubmitEditing={submit} />
      <Button title="Sign in" onPress={submit} loading={busy} />
    </Screen>
  );
}
