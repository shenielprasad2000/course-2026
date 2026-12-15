import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { CHECK_INTERVAL, getTimeOfDay, MESSAGES } from '../utils/timeOfDay';

function TimeOfDay() {
  const [timeOfDay, setTimeOfDay] = useState(() => getTimeOfDay());

  useEffect(() => {
    // React only renders again when the value really changes
    const timer = setInterval(() => {
      setTimeOfDay(getTimeOfDay());
    }, CHECK_INTERVAL);

    // Cleanup: stop the timer when the component is removed
    return () => clearInterval(timer);
  }, []);

  return (
    <View style={styles.container}>
      <Text style={styles.text}>{MESSAGES[timeOfDay]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    padding: 16,
  },
  text: {
    color: 'darkblue',
    fontSize: 36,
    fontWeight: 'bold',
  },
});

export default TimeOfDay;
