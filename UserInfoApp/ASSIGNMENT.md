# Assignment: User information app

A React Native app where you enter a name and an age. The submitted information appears in a scrollable list. One switch shows or hides the list, and another changes it between a compact and an expanded layout.

## Where each requirement is

| Requirement | Where |
|---|---|
| New React Native project | `UserInfoApp`, React Native 0.89.0 |
| State for the name and age | `components/UserForm.tsx` (while typing) and `App.tsx` (after submitting) |
| `TextInput` for the name and age | `components/UserForm.tsx` |
| `Pressable` to submit | `components/UserForm.tsx` |
| `ScrollView` with the information | `components/UserList.tsx` |
| `Switch` to show or hide the information | `components/SwitchRow.tsx`, used in `App.tsx` |
| `Switch` for the compact or expanded layout | `components/SwitchRow.tsx`, used in `App.tsx` |
| Tested on an emulator | See [Test results](#test-results) |
| Extra credit: Flexbox layout | `styles` in every component, see below |
| Extra credit: styling | `styles` in every component |

## Choices made

- **Two switches.** The assignment describes the switch in two ways: compact or expanded layout, and showing the information or not. The app has one switch for each.
- **A list of users.** Each submit adds a user to the list, with the newest first. This gives the `ScrollView` something to scroll.
- **Input check.** The name cannot be empty, and the age must be a whole number from 0 to 120. Otherwise the app shows an error message. The rules are in `utils/user.ts`.

The list is kept in memory only, so it is empty again after the app restarts.

## How it works

1. `UserForm` keeps the text of both inputs in state with `useState`.
2. Pressing **Submit** checks the input. If it is correct, `UserForm` calls `onSubmit`, and the inputs are cleared.
3. `App` adds the new user to the `users` state, and React shows the new list.
4. The switches change `showInfo` and `expanded` in `App`. When `showInfo` is false, the list is not rendered. `expanded` is passed to `UserList`, which chooses the layout.

## Flexbox

| Where | Style | Result |
|---|---|---|
| Inputs | `flexDirection: 'row'`, `flex: 3` and `flex: 1` | Next to each other, with the name three times as wide as the age |
| Switch rows and compact layout | `flexDirection: 'row'`, `justifyContent: 'space-between'` | One item on the left, one on the right |
| Submit button | `alignItems` and `justifyContent: 'center'` | Text in the center |
| List | `flex: 1` | Uses the rest of the screen and scrolls inside it |

## The code

These are all the files that were written or changed after creating the project. The other files come from the standard React Native template. The unused template package `@react-native/new-app-screen` was also removed from `package.json`.

### `App.tsx`

The main screen. It keeps the list of users and the state of both switches.

```tsx
import { useState } from 'react';
import { StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import SwitchRow from './components/SwitchRow';
import UserForm from './components/UserForm';
import UserList from './components/UserList';
import { User } from './utils/user';

function App() {
  const [users, setUsers] = useState<User[]>([]);
  const [showInfo, setShowInfo] = useState(true);
  const [expanded, setExpanded] = useState(false);

  const addUser = (name: string, age: number) => {
    // The newest user comes first, so it is visible without scrolling
    setUsers(current => [{ id: current.length + 1, name, age }, ...current]);
  };

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" />
      <SafeAreaView style={styles.container}>
        <Text style={styles.title} accessibilityRole="header">
          User information
        </Text>

        <UserForm onSubmit={addUser} />

        <View>
          <SwitchRow
            label="Show information"
            value={showInfo}
            onValueChange={setShowInfo}
          />
          <SwitchRow
            label="Expanded layout"
            value={expanded}
            onValueChange={setExpanded}
          />
        </View>

        {showInfo && <UserList users={users} expanded={expanded} />}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    gap: 16,
    paddingHorizontal: 16,
    paddingTop: 16,
    backgroundColor: '#f3f4f6',
  },
  title: {
    color: '#111827',
    fontSize: 28,
    fontWeight: 'bold',
  },
});

export default App;
```

### `components/UserForm.tsx`

The two `TextInput` fields, the error message and the `Pressable` button.

```tsx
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
```

### `components/UserList.tsx`

The `ScrollView` with the users, in the compact or expanded layout.

```tsx
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { User } from '../utils/user';

type UserListProps = {
  users: User[];
  expanded: boolean;
};

function UserList({ users, expanded }: UserListProps) {
  return (
    <ScrollView style={styles.list} contentContainerStyle={styles.content}>
      {users.length === 0 && (
        <Text style={styles.empty}>No information submitted yet.</Text>
      )}
      {users.map(user =>
        expanded ? (
          <View key={user.id} style={[styles.card, styles.expandedCard]}>
            <Text style={styles.label}>Name</Text>
            <Text style={styles.largeText}>{user.name}</Text>
            <Text style={styles.label}>Age</Text>
            <Text style={styles.largeText}>{user.age}</Text>
          </View>
        ) : (
          <View key={user.id} style={[styles.card, styles.compactCard]}>
            <Text style={[styles.text, styles.compactName]} numberOfLines={1}>
              {user.name}
            </Text>
            <Text style={styles.text}>{user.age}</Text>
          </View>
        ),
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: {
    flex: 1,
  },
  content: {
    gap: 8,
    paddingBottom: 16,
  },
  empty: {
    paddingVertical: 24,
    color: '#4b5563',
    fontSize: 16,
    textAlign: 'center',
  },
  card: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
    backgroundColor: 'white',
  },
  compactCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  compactName: {
    flexShrink: 1,
  },
  expandedCard: {
    padding: 16,
  },
  label: {
    color: '#4b5563',
    fontSize: 14,
  },
  text: {
    color: '#111827',
    fontSize: 16,
  },
  largeText: {
    marginBottom: 8,
    color: '#111827',
    fontSize: 22,
    fontWeight: 'bold',
  },
});

export default UserList;
```

### `components/SwitchRow.tsx`

A label with a `Switch`. The app uses it twice.

```tsx
import { StyleSheet, Switch, Text, View } from 'react-native';

type SwitchRowProps = {
  label: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
};

function SwitchRow({ label, value, onValueChange }: SwitchRowProps) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Switch
        value={value}
        onValueChange={onValueChange}
        accessibilityLabel={label}
        trackColor={{ false: '#9ca3af', true: '#93c5fd' }}
        thumbColor={value ? '#1d4ed8' : '#f3f4f6'}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
  },
  label: {
    flexShrink: 1,
    color: '#111827',
    fontSize: 16,
  },
});

export default SwitchRow;
```

### `utils/user.ts`

The `User` type and the input rules.

```ts
export type User = {
  id: number;
  name: string;
  age: number;
};

export const MAX_AGE = 120;

// Returns an error message, or null when the input is correct
export function validateUser(name: string, age: string): string | null {
  if (name.trim() === '') {
    return 'Please enter your name.';
  }
  // Only whole numbers: the keyboard can still type characters like . and -
  if (!/^\d+$/.test(age.trim()) || Number(age) > MAX_AGE) {
    return `Please enter an age from 0 to ${MAX_AGE}.`;
  }
  return null;
}
```

### `__tests__/UserInfo.test.tsx`

The automated tests for the input rules, the form, the list and the switches.

```tsx
/**
 * @format
 */

import React from 'react';
import { ScrollView, Switch, Text, TextInput } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import App from '../App';
import { validateUser } from '../utils/user';

const { act } = ReactTestRenderer;

let renderer: ReactTestRenderer.ReactTestRenderer;

beforeEach(async () => {
  await act(() => {
    renderer = ReactTestRenderer.create(<App />);
  });
});

afterEach(async () => {
  await act(() => renderer.unmount());
});

const byLabel = (type: React.ElementType, label: string) =>
  renderer.root
    .findAllByType(type)
    .find(node => node.props.accessibilityLabel === label)!;

const submitButton = () =>
  renderer.root.find(
    node => node.props.accessibilityRole === 'button' && node.props.onPress,
  );

const texts = () =>
  renderer.root.findAllByType(Text).map(node => String(node.props.children));

const submit = async (name: string, age: string) => {
  await act(() => {
    byLabel(TextInput, 'Name').props.onChangeText(name);
    byLabel(TextInput, 'Age').props.onChangeText(age);
  });
  await act(() => submitButton().props.onPress());
};

const toggle = (label: string, value: boolean) =>
  act(() => byLabel(Switch, label).props.onValueChange(value));

test.each([
  ['Sam', '0', true],
  ['Sam', '120', true],
  ['Sam', '121', false],
  ['Sam', '', false],
  ['Sam', '-1', false],
  ['Sam', '1.5', false],
  ['   ', '30', false],
])('name "%s" with age "%s": valid is %s', (name, age, valid) => {
  expect(validateUser(name, age) === null).toBe(valid);
});

test('shows the submitted user and clears the inputs', async () => {
  await submit(' Sam ', '30');

  expect(texts()).toEqual(expect.arrayContaining(['Sam', '30']));
  expect(byLabel(TextInput, 'Name').props.value).toBe('');
  expect(byLabel(TextInput, 'Age').props.value).toBe('');
});

test('shows the newest user first', async () => {
  await submit('Sam', '30');
  await submit('Robin', '41');

  expect(texts().indexOf('Robin')).toBeLessThan(texts().indexOf('Sam'));
});

test('shows an error for wrong input, and removes it after a correct submit', async () => {
  await submit('Sam', 'abc');
  expect(texts()).toContain('Please enter an age from 0 to 120.');
  expect(texts()).toContain('No information submitted yet.');

  await submit('Sam', '30');
  expect(texts()).not.toContain('Please enter an age from 0 to 120.');
});

test('the first switch hides and shows the information', async () => {
  await submit('Sam', '30');

  await toggle('Show information', false);
  expect(renderer.root.findAllByType(ScrollView)).toHaveLength(0);

  await toggle('Show information', true);
  expect(texts()).toContain('Sam');
});

test('the second switch changes between compact and expanded', async () => {
  await submit('Sam', '30');
  expect(texts()).not.toContain('Name');

  await toggle('Expanded layout', true);
  expect(texts()).toEqual(expect.arrayContaining(['Name', 'Sam', 'Age', '30']));
});
```

### `jest.setup.js`

Test setup, needed to show the app in the tests.

```js
/* eslint-env jest */

import mockSafeAreaContext from 'react-native-safe-area-context/jest/mock';

// Without this mock, SafeAreaProvider waits for the size of a real screen
// and shows nothing in the tests
jest.mock('react-native-safe-area-context', () => mockSafeAreaContext);
```

### `jest.config.js`

Changed to load `jest.setup.js`.

```js
module.exports = {
  preset: '@react-native/jest-preset',
  setupFiles: ['<rootDir>/jest.setup.js'],
};
```

## Test results

The app was tested on an Android 17 emulator.

| Wrong input | Compact | Expanded | Scrolled | Hidden |
|---|---|---|---|---|
| <img src="screenshots/error.png" width="150" alt="Error message when the name is empty"> | <img src="screenshots/compact.png" width="150" alt="Compact list of six users"> | <img src="screenshots/expanded.png" width="150" alt="Expanded list with labels"> | <img src="screenshots/scrolled.png" width="150" alt="Expanded list scrolled to the end"> | <img src="screenshots/hidden.png" width="150" alt="List hidden by the switch"> |

There are also 13 automated tests, and all of them pass. They check the input rules, submitting, the order of the list, the error message and both switches.

## How to run

With an Android emulator open:

```
npm install
npx react-native run-android
```

On Android 17, tap **Allow** if the app asks to find nearby devices. The app needs this to load its code from the computer.

To run the automated tests: `npm test`
