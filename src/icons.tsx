// 아이콘: react-native-svg 없이 View·Text로 그림 (네이티브 모듈 1개 절약).
import { Text, View } from 'react-native';

type P = { size?: number; color?: string };

export const SendIcon = ({ size = 22, color = '#fff' }: P) => (
  <Text style={{ fontSize: size, lineHeight: size + 2, color, fontWeight: '800' }}>↑</Text>
);

export const BackIcon = ({ size = 24, color = '#2B2233' }: P) => (
  <Text style={{ fontSize: size * 1.5, lineHeight: size * 1.5, color, marginTop: -2 }}>‹</Text>
);

export const LockIcon = ({ size = 12, color = '#9A8FA6' }: P) => {
  const w = size * 0.7;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'flex-end' }}>
      <View style={{ width: w * 0.7, height: size * 0.4, borderWidth: 1.5, borderBottomWidth: 0, borderColor: color, borderTopLeftRadius: w, borderTopRightRadius: w }} />
      <View style={{ width: w, height: size * 0.45, borderWidth: 1.5, borderColor: color, borderRadius: 2 }} />
    </View>
  );
};

// 원 안에 머리·어깨 실루엣
export const AvatarIcon = ({ size = 40 }: P) => (
  <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#E9DDFF', overflow: 'hidden', alignItems: 'center' }}>
    <View style={{ marginTop: size * 0.22, width: size * 0.35, height: size * 0.35, borderRadius: size, backgroundColor: '#B48CFF' }} />
    <View style={{ marginTop: size * 0.06, width: size * 0.66, height: size * 0.5, borderRadius: size * 0.33, backgroundColor: '#B48CFF' }} />
  </View>
);

export const GearIcon = ({ size = 22, color = '#9A8FA6' }: P) => (
  <Text style={{ fontSize: size, lineHeight: size + 2, color, fontWeight: '700' }}>⋮</Text>
);
