import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, font, size } from '../theme';
import { t, type Lang } from '../i18n';
import { AvatarIcon, CalendarIcon, GearIcon, LockIcon } from '../icons';

interface Props {
  name: string;
  lang: Lang;
  onSettings: () => void;
  onCalendar: () => void; // 📅 우리의 날들
}

// 대화 머리: 남친 아바타·이름 + "이 폰 안에서만" 한 줄(온디바이스 신뢰) + 캘린더·설정 (44px 터치)
export function ChatHeader({ name, lang, onSettings, onCalendar }: Props) {
  return (
    <View style={styles.header}>
      <AvatarIcon size={38} />
      <View style={styles.who}>
        <Text style={styles.name} numberOfLines={1} accessibilityRole="header">
          {name}
        </Text>
        <View style={styles.status}>
          <LockIcon size={11} />
          <Text style={styles.statusT} numberOfLines={1}>
            {t(lang, 'online')}
          </Text>
        </View>
      </View>
      <Pressable onPress={onCalendar} style={styles.btn} accessibilityRole="button" accessibilityLabel={t(lang, 'a11yCalendar')}>
        <CalendarIcon size={22} />
      </Pressable>
      <Pressable onPress={onSettings} style={styles.btn} accessibilityRole="button" accessibilityLabel={t(lang, 'settings')}>
        <GearIcon size={22} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 14,
    paddingRight: 6,
    paddingVertical: 6,
    backgroundColor: colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  who: { flex: 1 },
  name: { fontFamily: font, fontSize: size.title, fontWeight: '800', color: colors.text },
  status: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 1 },
  statusT: { fontFamily: font, fontSize: size.meta, color: colors.sub },
  btn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
