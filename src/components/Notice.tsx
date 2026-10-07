import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { colors, font, size } from '../theme';

// 화면 위 공지 띠: 사용자가 알아야 할 상태(AI 준비 중, 모델 없음). 대화창 흐름을 가리지 않게 헤더 아래 한 줄
export function Notice({ text, busy }: { text: string; busy?: boolean }) {
  return (
    <View style={styles.bar} accessibilityRole="alert">
      {busy && <ActivityIndicator size="small" color={colors.primary} />}
      <Text style={styles.text}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginHorizontal: 12,
    marginTop: 6,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  text: { fontFamily: font, fontSize: size.caption, color: colors.text, flexShrink: 1 },
});
