import { Component } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  CHECK_INTERVAL,
  getTimeOfDay,
  MESSAGES,
  TimeOfDayName,
} from '../utils/timeOfDay';

type TimeOfDayState = {
  timeOfDay: TimeOfDayName;
};

// Extra credit: the same result as TimeOfDay, written as a class component
class TimeOfDayClass extends Component<{}, TimeOfDayState> {
  // Same job as useState
  state: TimeOfDayState = { timeOfDay: getTimeOfDay() };

  timer?: ReturnType<typeof setInterval>;

  // Same job as useEffect with an empty dependency array
  componentDidMount() {
    this.timer = setInterval(() => {
      const timeOfDay = getTimeOfDay();
      // Unlike useState, setState renders again even if the value is the same
      if (timeOfDay !== this.state.timeOfDay) {
        this.setState({ timeOfDay });
      }
    }, CHECK_INTERVAL);
  }

  // Same job as the cleanup function of useEffect
  componentWillUnmount() {
    clearInterval(this.timer);
  }

  render() {
    return (
      <View style={styles.container}>
        <Text style={styles.text}>{MESSAGES[this.state.timeOfDay]}</Text>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    padding: 16,
  },
  text: {
    color: 'darkgreen',
    fontSize: 36,
    fontWeight: 'bold',
  },
});

export default TimeOfDayClass;
