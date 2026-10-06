import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme';
import { AvatarIcon, CalendarIcon, GearIcon } from '../icons';

interface Props {
  name: string;
  settingsLabel: string;
  onSettings: () => void;
  onCalendar: () => void; // 📅 우리의 날들
}

export function ChatHeader({ name, settingsLabel, onSettings, onCalendar }: Props) {
  return (
    <View style={styles.header}>
      <AvatarIcon size={32} />
      <Text style={styles.name} numberOfLines={1}>
        {name}
      </Text>
      <Pressable onPress={onCalendar} hitSlop={12} accessibilityLabel="calendar">
        <CalendarIcon size={20} />
      </Pressable>
      <Pressable onPress={onSettings} hitSlop={12} accessibilityLabel={settingsLabel}>
        <GearIcon size={20} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 10 },
  name: { flex: 1, fontSize: 16, fontWeight: '700', color: colors.text },
});
