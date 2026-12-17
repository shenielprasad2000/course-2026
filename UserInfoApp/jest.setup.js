/* eslint-env jest */

import mockSafeAreaContext from 'react-native-safe-area-context/jest/mock';

// Without this mock, SafeAreaProvider waits for the size of a real screen
// and shows nothing in the tests
jest.mock('react-native-safe-area-context', () => mockSafeAreaContext);
