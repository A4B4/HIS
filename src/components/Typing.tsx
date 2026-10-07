import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, View } from 'react-native';
import { colors, radius } from '../theme';

export function Typing() {
  const [dots] = useState(() => [0, 1, 2].map(() => new Animated.Value(0)));
  useEffect(() => {
    const anims = dots.map((v, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * 160),
          Animated.timing(v, { toValue: 1, duration: 300, useNativeDriver: true }),
          Animated.timing(v, { toValue: 0, duration: 300, useNativeDriver: true }),
          Animated.delay((2 - i) * 160),
        ]),
      ),
    );
    let alive = true;
    // 동작 줄이기 설정이면 점을 움직이지 않음 (접근성)
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduce) => alive && (reduce ? dots.forEach((v) => v.setValue(1)) : anims.forEach((a) => a.start())))
      .catch(() => {});
    return () => {
      alive = false;
      anims.forEach((a) => a.stop());
    };
  }, [dots]);
  return (
    <View style={styles.row}>
      <View style={styles.bubble}>
        {dots.map((v, i) => (
          <Animated.View
            key={i}
            style={[styles.dot, { opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) }] }]}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { paddingLeft: 54, marginTop: 6 },
  bubble: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    backgroundColor: colors.bubbleBf,
    borderRadius: radius.bubble,
    borderTopLeftRadius: 6,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 4,
  },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.secondary },
});
