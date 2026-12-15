import { View } from 'react-native';
import { WebView } from 'react-native-webview';
import styles from './YouTubePlayer.styles';

type YouTubePlayerProps = {
  videoIds: string[];
};

const EMBED_URL = 'https://www.youtube.com/embed/';

// YouTube refuses to play (error 153) unless the app identifies itself
const HEADERS = { Referer: 'https://com.mytextassignment' };

function YouTubePlayer({ videoIds }: YouTubePlayerProps) {
  const [firstId, ...nextIds] = videoIds;
  // loop=1 starts the list again after the last video
  const uri = `${EMBED_URL}${firstId}?autoplay=1&playsinline=1&loop=1&playlist=${nextIds.join(',')}`;

  return (
    <View style={styles.container}>
      <WebView
        source={{
          uri,
          headers: HEADERS,
        }}
        // Start playing right away, inside the page instead of fullscreen
        mediaPlaybackRequiresUserAction={false}
        allowsInlineMediaPlayback
        allowsFullscreenVideo
        // Block links in the player that would open YouTube.
        // isTopFrame can be undefined on Android, so compare with false
        originWhitelist={['*']}
        setSupportMultipleWindows={false}
        onShouldStartLoadWithRequest={({ url, isTopFrame }) =>
          isTopFrame === false || url.startsWith(EMBED_URL)
        }
      />
    </View>
  );
}

export default YouTubePlayer;
