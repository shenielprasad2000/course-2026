import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type FieldIssue, ValidationFailed, isAppError, messageOf } from '../../../../domain';
import { useUseCases } from '../AppContext';
import { AppMark, Button, ErrorNote, TextField } from '../components/Primitives';
import { type Palette, sizes, spacing, type, useStyles } from '../theme';

export function LoginScreen() {
  const { signIn } = useUseCases();
  const s = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [issues, setIssues] = useState<readonly FieldIssue[]>([]);

  const issueFor = (field: string): string | undefined => {
    const message = issues.find((i) => i.field === field)?.message;
    if (!message) return undefined;
    return field === 'email' ? 'Enter a valid email address.' : 'Enter your password.';
  };

  async function submit() {
    setBusy(true);
    setError(null);
    setIssues([]);
    try {
      await signIn.execute({ email: email.trim(), password });
      // The session store changes, and the navigator swaps to the signed-in screens.
    } catch (e) {
      if (e instanceof ValidationFailed) setIssues(e.issues);
      else setError(isAppError(e) ? e.message : messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={s.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[s.content, { paddingTop: insets.top + 48, paddingBottom: insets.bottom + spacing.xl }]} keyboardShouldPersistTaps="handled">
        <View style={s.brand}>
          <AppMark />
          <Text style={s.title} accessibilityRole="header">AXS Inventory</Text>
          <Text style={s.lede}>Sign in to check stock and record movements.</Text>
        </View>

        <View style={s.form}>
          <ErrorNote message={error} style={{ marginHorizontal: 0 }} />
          <TextField
            label="Email"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            textContentType="username"
            autoComplete="email"
            returnKeyType="next"
            error={issueFor('email')}
          />
          <TextField
            label="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            textContentType="password"
            autoComplete="password"
            returnKeyType="go"
            onSubmitEditing={submit}
            error={issueFor('password')}
          />
          <Button title="Sign in" size="lg" block onPress={submit} loading={busy} style={{ marginTop: spacing.sm }} />
        </View>
        <Text style={s.footer}>AXS Transportation Logistics</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function makeStyles(c: Palette) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: c.background },
    content: { flexGrow: 1, width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: spacing.lg },
    brand: { alignItems: 'center', gap: 10, paddingHorizontal: spacing.xl, marginBottom: spacing.xxl },
    title: { ...type.title1, color: c.label, marginTop: spacing.sm },
    lede: { ...type.subheadline, color: c.secondaryLabel, textAlign: 'center' },
    form: { gap: 10 },
    footer: { ...type.footnote, color: c.secondaryLabel, textAlign: 'center', marginTop: 'auto', paddingTop: spacing.xxl, minHeight: sizes.touch },
  });
}
