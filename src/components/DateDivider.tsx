import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme';

export function DateDivider({ label }: { label: string }) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.text}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignSelf: 'center',
    marginVertical: 14,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: colors.divider,
  },
  text: { fontSize: 11, color: colors.sub },
});
