import { Linking, Platform, Text } from 'react-native';
import styles from './MyText.styles';

type MyTextProps = {
  name: string;
};

const WEB_URL = 'https://www.google.com';

// Chrome has its own URL scheme, and it differs per platform
const CHROME_URL =
  Platform.OS === 'ios'
    ? 'googlechromes://www.google.com'
    : `googlechrome://navigate?url=${WEB_URL}`;

function MyText({ name }: MyTextProps) {
  // Event handler: runs every time the text is pressed
  const handlePress = async () => {
    try {
      await Linking.openURL(CHROME_URL);
    } catch {
      // Chrome is not installed: use the default browser instead
      await Linking.openURL(WEB_URL);
    }
  };

  return (
    <Text style={styles.text} onPress={handlePress}>
      Hello, {name}
    </Text>
  );
}

export default MyText;
