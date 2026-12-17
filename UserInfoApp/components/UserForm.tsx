import { useState } from 'react';
import {
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { validateUser } from '../utils/user';

type UserFormProps = {
  onSubmit: (name: string, age: number) => void;
};

function UserForm({ onSubmit }: UserFormProps) {
  const [name, setName] = useState('');
  const [age, setAge] = useState(''); // a TextInput always works with text
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = () => {
    const message = validateUser(name, age);
    setError(message);
    if (message !== null) {
      return;
    }

    onSubmit(name.trim(), Number(age));
    setName('');
    setAge('');
    Keyboard.dismiss();
  };

  return (
    <View style={styles.container}>
      <View style={styles.inputRow}>
        <TextInput
          style={[styles.input, styles.nameInput]}
          value={name}
          onChangeText={setName}
          placeholder="Name"
          placeholderTextColor="#6b7280"
          accessibilityLabel="Name"
          autoCapitalize="words"
          maxLength={50}
        />
        <TextInput
          style={[styles.input, styles.ageInput]}
          value={age}
          onChangeText={setAge}
          placeholder="Age"
          placeholderTextColor="#6b7280"
          accessibilityLabel="Age"
          keyboardType="number-pad"
          maxLength={3}
          onSubmitEditing={handleSubmit}
        />
      </View>

      {error !== null && (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      )}

      <Pressable
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
        onPress={handleSubmit}
        accessibilityRole="button"
      >
        <Text style={styles.buttonText}>Submit</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 12,
  },
  inputRow: {
    flexDirection: 'row',
    gap: 12,
  },
  input: {
    minHeight: 48,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#9ca3af',
    borderRadius: 8,
    backgroundColor: 'white',
    color: '#111827',
    fontSize: 16,
  },
  // The name gets three times as much of the row as the age
  nameInput: {
    flex: 3,
  },
  ageInput: {
    flex: 1,
  },
  error: {
    color: '#b91c1c',
    fontSize: 14,
  },
  button: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: '#1d4ed8',
  },
  pressed: {
    backgroundColor: '#1e3a8a',
  },
  buttonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
});

export default UserForm;
