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
