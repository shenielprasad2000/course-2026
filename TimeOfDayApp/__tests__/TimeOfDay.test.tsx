/**
 * @format
 */

import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import TimeOfDay from '../components/TimeOfDay';
import TimeOfDayClass from '../components/TimeOfDayClass';
import { getTimeOfDay } from '../utils/timeOfDay';

const at = (hour: number, minute = 0, second = 0) =>
  new Date(2026, 0, 15, hour, minute, second);

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

test.each([
  [0, 'night'],
  [4, 'night'],
  [5, 'morning'],
  [11, 'morning'],
  [12, 'afternoon'],
  [16, 'afternoon'],
  [17, 'evening'],
  [20, 'evening'],
  [21, 'night'],
  [23, 'night'],
])('hour %i is %s', (hour, expected) => {
  expect(getTimeOfDay(at(hour, 0))).toBe(expected);
  expect(getTimeOfDay(at(hour, 59, 59))).toBe(expected);
});

describe.each([
  ['function component', TimeOfDay],
  ['class component', TimeOfDayClass],
])('%s', (_name, TimeOfDayComponent) => {
  test.each([
    [at(4, 59, 59), 'Good night!', 'Good morning!'],
    [at(11, 59, 59), 'Good morning!', 'Good afternoon!'],
    [at(16, 59, 59), 'Good afternoon!', 'Good evening!'],
    [at(20, 59, 59), 'Good evening!', 'Good night!'],
  ])('at %s changes "%s" to "%s"', async (start, before, after) => {
    jest.setSystemTime(start);
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(() => {
      renderer = ReactTestRenderer.create(<TimeOfDayComponent />);
    });
    const message = () => renderer.root.findByType(Text).props.children;

    expect(message()).toBe(before);

    await ReactTestRenderer.act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(message()).toBe(after);

    // The timer must stop when the component is removed
    await ReactTestRenderer.act(() => {
      renderer.unmount();
    });
    expect(jest.getTimerCount()).toBe(0);
  });
});
