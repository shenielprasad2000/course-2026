import { useState } from 'react';
import { Text } from 'react-native';
import YouTubePlayer from './YouTubePlayer';
import styles from './MyText.styles';

type MyTextProps = {
  name: string;
};

// Michael Jackson songs, played in this order.
// Each ID is the part after "v=" in a YouTube link
const VIDEO_IDS = [
  'Zi_XLOBDo_Y', // Billie Jean
  'oRdxUFDoQe0', // Beat It
  'sOnqjkJTMaA', // Thriller
  'h_D3VFfhvs4', // Smooth Criminal
  'yURRmWtbTbo', // Don't Stop 'Til You Get Enough
  'LJ7qXHjxj_0', // Give In To Me
];

function MyText({ name }: MyTextProps) {
  const [isVideoVisible, setIsVideoVisible] = useState(false);

  // Event handler: shows the video, or hides it when pressed again
  const handlePress = () => {
    setIsVideoVisible(visible => !visible);
  };

  return (
    <>
      <Text style={styles.text} onPress={handlePress}>
        Hello, {name}
      </Text>
      {isVideoVisible && <YouTubePlayer videoIds={VIDEO_IDS} />}
    </>
  );
}

export default MyText;
