import Svg, { Circle, Path } from 'react-native-svg';
import { colors } from './theme';

type P = { size?: number; color?: string };

export const SendIcon = ({ size = 22, color = colors.onPrimary }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M4 12l16-8-6 16-2.5-6.5L4 12z" fill={color} />
  </Svg>
);

export const CalendarIcon = ({ size = 22, color = colors.sub }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M5 6.5A1.5 1.5 0 0 1 6.5 5h11A1.5 1.5 0 0 1 19 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 17.5v-11z" stroke={color} strokeWidth={1.8} />
    <Path d="M5 9.5h14M9 3.5v3M15 3.5v3" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    <Path d="M12 16.2c-1.6-1-2.6-1.9-2.6-2.9a1.3 1.3 0 0 1 2.6-.4 1.3 1.3 0 0 1 2.6.4c0 1-1 1.9-2.6 2.9z" fill={colors.primary} />
  </Svg>
);

export const SmileIcon = ({ size = 22, color = colors.sub }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx={12} cy={12} r={8.5} stroke={color} strokeWidth={1.8} />
    <Circle cx={9} cy={10} r={1.2} fill={color} />
    <Circle cx={15} cy={10} r={1.2} fill={color} />
    <Path d="M8.5 14c1 1.5 2.2 2.2 3.5 2.2s2.5-.7 3.5-2.2" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
  </Svg>
);

export const BackIcon = ({ size = 24, color = colors.text }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M15 5l-7 7 7 7" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

export const NextIcon = ({ size = 24, color = colors.text }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M9 5l7 7-7 7" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

export const CloseIcon = ({ size = 16, color = colors.sub }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M6 6l12 12M18 6L6 18" stroke={color} strokeWidth={2.2} strokeLinecap="round" />
  </Svg>
);

export const PlusIcon = ({ size = 22, color = colors.onPrimary }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M12 5v14M5 12h14" stroke={color} strokeWidth={2.4} strokeLinecap="round" />
  </Svg>
);

export const LockIcon = ({ size = 12, color = colors.sub }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M6 11h12v9H6z" stroke={color} strokeWidth={2} strokeLinejoin="round" />
    <Path d="M8.5 11V8a3.5 3.5 0 017 0v3" stroke={color} strokeWidth={2} />
  </Svg>
);

export const HeartIcon = ({ size = 12, color = colors.primary }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.1 0 3.6 1.2 5.3 3.1 1.7-1.9 3.2-3.1 5.3-3.1 3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21z" fill={color} />
  </Svg>
);

export const AvatarIcon = ({ size = 40 }: P) => (
  <Svg width={size} height={size} viewBox="0 0 40 40">
    <Circle cx={20} cy={20} r={20} fill={colors.bubbleBf} />
    <Circle cx={20} cy={16} r={7} fill={colors.secondary} />
    <Path d="M7 34c2-7 7.5-10 13-10s11 3 13 10" fill={colors.secondary} />
  </Svg>
);

export const GearIcon = ({ size = 22, color = colors.sub }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx={12} cy={12} r={3} stroke={color} strokeWidth={1.8} />
    <Path
      d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"
      stroke={color}
      strokeWidth={1.6}
      strokeLinejoin="round"
    />
  </Svg>
);
