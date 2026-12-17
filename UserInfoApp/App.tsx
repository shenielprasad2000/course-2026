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
