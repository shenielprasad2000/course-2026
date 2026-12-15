# Assignment: TimeOfDay component

A React Native app that shows a greeting based on the current time of day. The greeting changes by itself while the app is open.

| Time | Message |
|---|---|
| 05:00 – 11:59 | Good morning! |
| 12:00 – 16:59 | Good afternoon! |
| 17:00 – 20:59 | Good evening! |
| 21:00 – 04:59 | Good night! |

The assignment does not specify the hours, so these were chosen for this project.

## Where each requirement is

| Requirement | Where |
|---|---|
| New project made with the command line | `TimeOfDayApp`, React Native 0.89.0 |
| Functional component `TimeOfDay` | `components/TimeOfDay.tsx` |
| `useState` with the current time of day | `TimeOfDay.tsx`, using `getTimeOfDay()` |
| JavaScript `Date` object | `utils/timeOfDay.ts` |
| `useEffect` that updates the state | `TimeOfDay.tsx`, with a timer |
| A different message for each time of day | `MESSAGES` in `utils/timeOfDay.ts` |
| `Text` wrapped in a `View` | `TimeOfDay.tsx`, in the `return` |
| Stylesheet for the text | `styles` in `TimeOfDay.tsx`: color, fontSize, fontWeight |
| Imported and rendered in `App` | `App.tsx` |
| Tested on an emulator | See [Test results](#test-results) |
| Extra credit: class component | `components/TimeOfDayClass.tsx` |

## The code

### `components/TimeOfDay.tsx`

```tsx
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
```

How it works:

1. `useState` stores the time of day when the component first appears.
2. `useEffect` starts a timer that checks the clock every second. The empty array `[]` means the timer is started only once.
3. When the time of day changes, the state changes, and React shows the new message.
4. The function returned by `useEffect` stops the timer when the component is removed.

### `utils/timeOfDay.ts`

The hours and messages are in a separate file because both components use them.

```ts
export type TimeOfDayName = 'morning' | 'afternoon' | 'evening' | 'night';

export const MESSAGES: Record<TimeOfDayName, string> = {
  morning: 'Good morning!',
  afternoon: 'Good afternoon!',
  evening: 'Good evening!',
  night: 'Good night!',
};

// How often the components check the clock, in milliseconds
export const CHECK_INTERVAL = 1000;

export function getTimeOfDay(date: Date = new Date()): TimeOfDayName {
  const hour = date.getHours(); // 0 - 23, in the local time of the device

  if (hour >= 5 && hour < 12) {
    return 'morning';
  }
  if (hour >= 12 && hour < 17) {
    return 'afternoon';
  }
  if (hour >= 17 && hour < 21) {
    return 'evening';
  }
  return 'night';
}
```

### `App.tsx`

The app shows both versions: the function component in blue and the class component in green.

```tsx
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
```

## Extra credit: class component

### `components/TimeOfDayClass.tsx`

```tsx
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
```

The same steps in both versions:

| Step | Function component | Class component |
|---|---|---|
| Store the time of day | `useState` | `state` and `this.setState` |
| Start the timer | `useEffect` with `[]` | `componentDidMount` |
| Stop the timer | Function returned by `useEffect` | `componentWillUnmount` |
| Show the message | `return` | `render()` |

## Test results

The app was tested on an Android 17 emulator. With the app open, the emulator clock was set to just before each change. Both components showed the new message without restarting the app.

| After 05:00 | After 12:00 | After 17:00 | After 21:00 |
|---|---|---|---|
| <img src="screenshots/morning.png" width="180" alt="Good morning!"> | <img src="screenshots/afternoon.png" width="180" alt="Good afternoon!"> | <img src="screenshots/evening.png" width="180" alt="Good evening!"> | <img src="screenshots/night.png" width="180" alt="Good night!"> |

There are also 19 automated tests, and all of them pass. They check the hours, the four message changes in both components, and that the timer stops.

## How to run

With an Android emulator open:

```
npm install
npx react-native run-android
```

On Android 17, tap **Allow** when the app asks to find nearby devices. The app needs this to load its code from the computer.

To run the automated tests: `npm test`
