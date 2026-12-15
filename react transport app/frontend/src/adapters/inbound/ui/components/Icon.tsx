import Svg, { Circle, Path } from 'react-native-svg';

/**
 * Line icons in the spirit of SF Symbols, drawn on a 24 x 24 grid.
 * Swapping to another icon set means replacing this one file.
 */
const PATHS = {
  home: ['M3.5 10.6 12 3.8l8.5 6.8V19a1.5 1.5 0 0 1-1.5 1.5h-3.8v-6.2H8.8v6.2H5A1.5 1.5 0 0 1 3.5 19z'],
  camera: ['M4.5 7.5h3l1.6-2.3a1 1 0 0 1 .8-.4h4.2a1 1 0 0 1 .8.4l1.6 2.3h3A1.5 1.5 0 0 1 21 9v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18V9a1.5 1.5 0 0 1 1.5-1.5z', 'M12 9.6a3.5 3.5 0 1 0 0 7 3.5 3.5 0 1 0 0-7z'],
  box: ['M12 3 3.5 7.3v9.4L12 21l8.5-4.3V7.3z', 'M3.5 7.3 12 11.6l8.5-4.3', 'M12 11.6V21', 'M7.8 5.2l8.4 4.3'],
  bell: ['M6 16.5V11a6 6 0 0 1 12 0v5.5l1.6 2.1H4.4z', 'M10 20.6a2 2 0 0 0 4 0'],
  'chevron-right': ['M9.5 5.5 16 12l-6.5 6.5'],
  'chevron-left': ['M14.5 5.5 8 12l6.5 6.5'],
  'chevron-down': ['M5.5 9.5 12 16l6.5-6.5'],
  'chevron-updown': ['M8 9.5 12 5.5l4 4', 'M8 14.5l4 4 4-4'],
  plus: ['M12 5v14', 'M5 12h14'],
  xmark: ['M6.5 6.5l11 11', 'M17.5 6.5l-11 11'],
  checkmark: ['M5 12.6 9.6 17 19 7.4'],
  search: ['M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 1 0 0-13z', 'M15.4 15.4 20 20'],
  'search-x': ['M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 1 0 0-13z', 'M15.4 15.4 20 20', 'M8.4 8.4l4.2 4.2', 'M12.6 8.4l-4.2 4.2'],
  flag: ['M5.5 21V4', 'M5.5 4.5h11.5l-2.3 4.2 2.3 4.3H5.5'],
  flashlight: ['M8 3h8v4l-2 3v11h-4V10L8 7z', 'M8 7h8', 'M12 13.2v2.2'],
  grid: ['M4 4h6.5v6.5H4z', 'M13.5 4H20v6.5h-6.5z', 'M4 13.5h6.5V20H4z', 'M13.5 13.5H20V20h-6.5z'],
  warehouse: ['M3 9.6 12 4l9 5.6V20H3z', 'M7 20v-7.2h10V20', 'M7 16.4h10'],
  inbox: ['M4 13.5 6.6 5h10.8l2.6 8.5V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z', 'M4 13.5h5l1 2h4l1-2h5'],
  'arrow-up': ['M12 19.5V5', 'M6 11l6-6 6 6'],
  'arrow-down': ['M12 4.5V19', 'M6 13l6 6 6-6'],
  'arrow-left-right': ['M4 8h15', 'M15.5 4.5 19 8l-3.5 3.5', 'M20 16H5', 'M8.5 12.5 5 16l3.5 3.5'],
  clock: ['M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 1 0 0-17z', 'M12 7.5V12l3 2'],
  user: ['M12 4.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 1 0 0-7z', 'M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5'],
  users: ['M9 5a3.2 3.2 0 1 0 0 6.4A3.2 3.2 0 1 0 9 5z', 'M3 19.5c.7-3.2 3.1-5 6-5s5.3 1.8 6 5', 'M16 5.3a3 3 0 0 1 0 5.8', 'M17.5 14.7c1.8.6 3 2.2 3.5 4.8'],
  'circle-check': ['M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 1 0 0-17z', 'M8 12.3l2.7 2.7L16 9.6'],
  tag: ['M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3-8.7 8.7z', 'M8 6.8a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 1 0 0-2.4z'],
  barcode: ['M4 5v14', 'M7 5v14', 'M10.5 5v14', 'M13 5v14', 'M16.5 5v14', 'M20 5v14'],
  truck: ['M2.5 6.5h11v10h-11z', 'M13.5 9.5h4l3 3.5v3.5h-7', 'M6.5 15.7a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 1 0 0-3.6z', 'M17 15.7a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 1 0 0-3.6z'],
  layers: ['M12 3.5 3 8l9 4.5L21 8z', 'M3 12l9 4.5 9-4.5', 'M3 16l9 4.5 9-4.5'],
  pin: ['M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z', 'M12 7.7a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 1 0 0-4.6z'],
  clipboard: ['M8 4.5H6.5A1.5 1.5 0 0 0 5 6v13.5A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H16', 'M9 3h6v3H9z', 'M8.5 13l2 2 4.5-4.5'],
  shield: ['M12 3l7.5 3v5.5c0 4.5-3.2 8.2-7.5 9.5-4.3-1.3-7.5-5-7.5-9.5V6z'],
  link: ['M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1', 'M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1'],
  lock: ['M6 11h12v9.5H6z', 'M8.5 11V8a3.5 3.5 0 0 1 7 0v3'],
  trash: ['M4.5 6.5h15', 'M9.5 6.5V4.5h5v2', 'M6.5 6.5l1 13.5h9l1-13.5'],
  pencil: ['M4 20l1-4.5L15.5 5a2.1 2.1 0 0 1 3 3L8 18.5z'],
  warning: ['M12 4 2.8 19.5h18.4z', 'M12 10v4.5', 'M12 17v.4'],
  gauge: ['M4 18a8 8 0 1 1 16 0', 'M12 18l4-5'],
  building: ['M4 20.5V5h9v15.5', 'M13 9.5h7v11', 'M7 8.5h3', 'M7 12h3', 'M7 15.5h3', 'M16 13h1.5', 'M16 16.5h1.5', 'M2.5 20.5h19'],
  'sign-out': ['M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14', 'M9.5 8l-4 4 4 4', 'M5.5 12H16'],
  refresh: ['M20 12a8 8 0 1 1-2.3-5.6', 'M20 4v4.5h-4.5'],
  qrcode: ['M4 4h6v6H4z', 'M14 4h6v6h-6z', 'M4 14h6v6H4z', 'M14 14h2.5v2.5H14z', 'M17.5 17.5H20V20h-2.5z', 'M14 19h1', 'M19 14h1'],
} as const;

export type IconName = keyof typeof PATHS | 'ellipsis';

export function Icon({ name, size = 22, color, strokeWidth = 1.8 }: { name: IconName; size?: number; color: string; strokeWidth?: number }) {
  if (name === 'ellipsis') {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {[5.5, 12, 18.5].map((cx) => <Circle key={cx} cx={cx} cy={12} r={1.9} fill={color} />)}
      </Svg>
    );
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {PATHS[name].map((d) => (
        <Path key={d} d={d} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </Svg>
  );
}
