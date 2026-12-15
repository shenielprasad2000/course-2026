import { StyleSheet } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import TimeOfDay from './components/TimeOfDay';
import TimeOfDayClass from './components/TimeOfDayClass';

function App() {
  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.container}>
        <TimeOfDay />
        {/* Extra credit: class component version */}
        <TimeOfDayClass />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'white',
  },
});

export default App;
