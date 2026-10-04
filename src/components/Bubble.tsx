import { Platform, StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '../theme';
import { keepAll, type Msg } from '../logic';
import { fmtTime, t, type Lang } from '../i18n';
import { AvatarIcon } from '../icons';

interface Props {
  msg: Msg;
  lang: Lang;
  first: boolean;
  showTime: boolean;
  name: string;
}

export function Bubble({ msg, lang, first, showTime, name }: Props) {
  const me = msg.sender === 'me';
  const meta = (
    <View style={[styles.meta, me ? styles.metaMe : null]}>
      {me && msg.read && <Text style={styles.read}>{t(lang, 'read')}</Text>}
      {showTime && <Text style={styles.time}>{fmtTime(lang, msg.ts)}</Text>}
    </View>
  );
  return (
    <View style={[styles.row, me ? styles.rowMe : null, first ? styles.gap : null]}>
      {!me && <View style={styles.avatar}>{first && <AvatarIcon size={38} />}</View>}
      <View style={styles.col}>
        {!me && first && <Text style={styles.name}>{name}</Text>}
        <View style={[styles.line, me ? styles.lineMe : null]}>
          {me && meta}
          <View style={[styles.bubble, me ? styles.bMe : styles.bBf]}>
            <Text style={styles.text} lineBreakStrategyIOS="hangul-word">
              {keepAll(msg.text)}
            </Text>
          </View>
          {!me && meta}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', paddingHorizontal: 12, marginTop: 4 },
  rowMe: { justifyContent: 'flex-end' },
  gap: { marginTop: 12 },
  avatar: { width: 42 },
  col: { flexShrink: 1, maxWidth: '78%' },
  name: { fontSize: 12, color: colors.sub, marginBottom: 4, marginLeft: 2 },
  line: { flexDirection: 'row', alignItems: 'flex-end' },
  lineMe: { justifyContent: 'flex-end' },
  bubble: { paddingHorizontal: 13, paddingVertical: 9, borderRadius: radius.bubble, flexShrink: 1 },
  bBf: { backgroundColor: colors.bubbleBf, borderTopLeftRadius: 6 },
  bMe: {
    backgroundColor: colors.bubbleMe,
    borderTopRightRadius: 6,
    borderWidth: 1,
    borderColor: colors.bubbleMeBorder,
  },
  text: {
    fontSize: 15,
    lineHeight: 21,
    color: colors.text,
    ...(Platform.OS === 'web' ? ({ wordBreak: 'keep-all', overflowWrap: 'anywhere' } as object) : null),
  },
  meta: { marginHorizontal: 5, alignItems: 'flex-start' },
  metaMe: { alignItems: 'flex-end' },
  read: { fontSize: 10, color: colors.accent, fontWeight: '600' },
  time: { fontSize: 10, color: colors.sub },
});
