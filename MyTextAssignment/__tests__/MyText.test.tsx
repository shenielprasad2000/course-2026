/**
 * @format
 */

import React from 'react';
import { Linking, Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { WebView } from 'react-native-webview';
import MyText from '../components/MyText';

// The real WebView needs native code, which does not exist in Jest
jest.mock('react-native-webview', () => ({ WebView: () => null }));

test('pressing the text plays the video inside the app', async () => {
  const openURL = jest.spyOn(Linking, 'openURL');
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(() => {
    renderer = ReactTestRenderer.create(<MyText name="Prasad" />);
  });
  const press = () =>
    ReactTestRenderer.act(() => {
      renderer.root.findByType(Text).props.onPress();
    });

  expect(renderer.root.findAllByType(WebView)).toHaveLength(0);

  await press();
  const { source, onShouldStartLoadWithRequest } =
    renderer.root.findByType(WebView).props;
  // Starts with Billie Jean, then continues with the other songs
  expect(source.uri).toContain('https://www.youtube.com/embed/Zi_XLOBDo_Y?');
  expect(source.uri).toContain('playlist=oRdxUFDoQe0,sOnqjkJTMaA,');
  expect(onShouldStartLoadWithRequest({ url: source.uri })).toBe(true);
  expect(
    onShouldStartLoadWithRequest({ url: 'https://www.youtube.com/watch?v=x' }),
  ).toBe(false);
  expect(openURL).not.toHaveBeenCalled();

  await press();
  expect(renderer.root.findAllByType(WebView)).toHaveLength(0);
});
