import { memo } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '../theme';
import type { Msg } from '../logic';
import { fmtTime, t, type Lang } from '../i18n';
import { AvatarIcon, HeartIcon } from '../icons';

// 한글 단어 중간 줄바꿈 방지.
// web: CSS word-break: keep-all 사용(Bubble 스타일). iOS: lineBreakStrategyIOS="hangul-word".
// Android: keep-all 미지원 → 단어 내부 글자 사이에 WORD JOINER(U+2060) 삽입.
const WJ = '⁠';
function keepAll(text: string): string {
  if (Platform.OS !== 'android') return text;
  return text.replace(/[가-힣ㄱ-ㆎ]{2,}/g, (w) => w.split('').join(WJ));
}

const bigEmoji = (t: string) => /^(\p{Extended_Pictographic}(️|‍\p{Extended_Pictographic})*\s*){1,3}$/u.test(t.trim());

interface Props {
  msg: Msg;
  lang: Lang;
  first: boolean;
  showTime: boolean;
  onLongPress?: (id: string) => void; // 남친 답장 ♡ 토글
}

// memo: 새 말풍선이 올 때 지난 말풍선 전체를 다시 그리지 않음 (긴 대화 스크롤 버벅임)
export const Bubble = memo(function Bubble({ msg, lang, first, showTime, onLongPress }: Props) {
  const me = msg.sender === 'me';
  const meta = (
    <View style={[styles.meta, me ? styles.metaMe : null]}>
      {me && msg.read && <Text style={styles.read}>{t(lang, 'read')}</Text>}
      {msg.liked && <HeartIcon size={11} />}
      {showTime && <Text style={styles.time}>{fmtTime(lang, msg.ts)}</Text>}
    </View>
  );
  return (
    <View style={[styles.row, me ? styles.rowMe : null, first ? styles.gap : null]}>
      {!me && <View style={styles.avatar}>{first && <AvatarIcon size={38} />}</View>}
      <View style={styles.col}>
        <View style={[styles.line, me ? styles.lineMe : null]}>
          {me && meta}
          {msg.image ? (
            // 그녀가 보낸 사진 (함께 쓴 말이 있으면 아래에)
            <View style={styles.photoWrap}>
              <Image source={{ uri: msg.image }} style={styles.photo} resizeMode="cover" />
              {!!msg.text && <Text style={[styles.text, styles.caption]}>{keepAll(msg.text)}</Text>}
            </View>
          ) : bigEmoji(msg.text) ? (
            // 이모지만 1~3개면 카톡처럼 말풍선 없이 크게
            <Pressable disabled={me || !onLongPress} onLongPress={() => onLongPress?.(msg.id)} delayLongPress={350}>
              <Text style={styles.big}>{msg.text}</Text>
            </Pressable>
          ) : (
            <Pressable
              disabled={me || !onLongPress}
              onLongPress={() => onLongPress?.(msg.id)}
              delayLongPress={350}
              style={[styles.bubble, me ? styles.bMe : styles.bBf]}
            >
              <Text style={styles.text} lineBreakStrategyIOS="hangul-word">
                {keepAll(msg.text)}
              </Text>
            </Pressable>
          )}
          {!me && meta}
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', paddingHorizontal: 12, marginTop: 4 },
  rowMe: { justifyContent: 'flex-end' },
  gap: { marginTop: 12 },
  avatar: { width: 42 },
  col: { flexShrink: 1, maxWidth: '78%' },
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
  photoWrap: { borderRadius: radius.bubble, overflow: 'hidden', backgroundColor: colors.bubbleMe, borderWidth: 1, borderColor: colors.bubbleMeBorder },
  photo: { width: 200, height: 200 },
  caption: { paddingHorizontal: 12, paddingVertical: 8 },
  big: { fontSize: 44, lineHeight: 54 },
  meta: { marginHorizontal: 5, alignItems: 'flex-start' },
  metaMe: { alignItems: 'flex-end' },
  read: { fontSize: 10, color: colors.accent, fontWeight: '600' },
  time: { fontSize: 10, color: colors.sub },
});
