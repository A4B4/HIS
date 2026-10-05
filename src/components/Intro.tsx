import { useEffect, useState } from 'react';
import { Animated, Image, StyleSheet, Text } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { t, type Lang } from '../i18n';

// 앱을 켤 때 브랜드 인트로 (약 1.5초 후 사라짐). Android 12+ 시스템 스플래시는 아이콘+단색만 돼서 앱 안에서 보여 줌
// 배경은 아이콘과 같은 핑크→라벤더 그라데이션 (assets/source/icon-render.cjs)
const SHOW_MS = 1400;
const FADE_MS = 400;

export function Intro({ lang, onDone }: { lang: Lang; onDone: () => void }) {
  const [opacity] = useState(() => new Animated.Value(1));
  useEffect(() => {
    const fade = setTimeout(() => Animated.timing(opacity, { toValue: 0, duration: FADE_MS, useNativeDriver: true }).start(onDone), SHOW_MS);
    const guard = setTimeout(onDone, SHOW_MS + FADE_MS + 600); // 애니메이션이 멈춰도(화면 안 그려짐 등) 인트로가 남지 않게
    return () => {
      clearTimeout(fade);
      clearTimeout(guard);
    };
  }, [opacity, onDone]);

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.wrap, { opacity }]}>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <LinearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFD3E6" />
            <Stop offset="1" stopColor="#C7B2FF" />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#bg)" />
      </Svg>
      <Image source={require('../../assets/icon.png')} style={styles.icon} />
      <Text style={styles.title}>{t(lang, 'appTitle')}</Text>
      <Text style={styles.tagline}>{t(lang, 'tagline')}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#E3C3F2' }, // 그라데이션이 그려지기 전 대비용
  icon: { width: 112, height: 112, borderRadius: 28 },
  title: { marginTop: 20, fontSize: 28, fontWeight: '800', color: '#7A4FD6' },
  tagline: { marginTop: 8, fontSize: 15, color: '#7A4FD6', opacity: 0.85 },
});
