import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, font, radius, size } from '../theme';
import { t, type Lang } from '../i18n';
import { SendIcon, SmileIcon } from '../icons';

// 이모티콘 입력판: 그녀가 자주 쓰는 이모지(앞) + 기본 이모지 + 문자 이모티콘. 누르면 입력창 끝에 붙음
// 이모지 모양은 폰 글꼴(삼성 폰이면 삼성 이모지)로 보임. 삼성 키보드의 이모지·이모티콘도 그대로 쓸 수 있음
const BASE_EMOJI = ['🥰', '😊', '🥺', '😂', '😭', '😘', '❤️', '👍', '🙏', '✨', '💪', '😴', '🤔', '😡', '🎉', '🍀'];
const TEXT_EMOTICONS = ['ㅎㅎ', 'ㅋㅋㅋ', 'ㅠㅠ', '^^', '♡', '~', '!!', '헤헤', '흥', '에휴'];

interface Props {
  lang: Lang;
  onSend: (text: string) => void;
  onTyping?: () => void;
  frequent?: string[]; // 그녀가 자주 쓰는 이모지
}

export function InputBar({ lang, onSend, onTyping, frequent = [] }: Props) {
  const [text, setText] = useState('');
  const [panel, setPanel] = useState(false);
  const submit = () => {
    if (!text.trim()) return;
    onSend(text);
    setText('');
  };
  const insert = (token: string) => {
    setText((t) => t + token);
    onTyping?.();
  };
  const emoji = [...new Set([...frequent, ...BASE_EMOJI])].slice(0, 20);
  return (
    <View>
      {panel && (
        <ScrollView style={styles.panel} contentContainerStyle={styles.grid} keyboardShouldPersistTaps="handled">
          {emoji.map((e) => (
            <Pressable key={e} onPress={() => insert(e)} style={styles.cell} accessibilityLabel={e}>
              <Text style={styles.emoji}>{e}</Text>
            </Pressable>
          ))}
          {TEXT_EMOTICONS.map((e) => (
            <Pressable key={e} onPress={() => insert(e)} style={[styles.cell, styles.textCell]} accessibilityLabel={e}>
              <Text style={styles.textEmo}>{e}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
      <View style={styles.bar}>
        <Pressable onPress={() => setPanel((p) => !p)} style={styles.tool} accessibilityRole="button" accessibilityLabel={t(lang, 'a11yEmoji')} accessibilityState={{ expanded: panel }}>
          <SmileIcon color={panel ? colors.primaryText : undefined} />
        </Pressable>
        <TextInput
          style={styles.input}
          value={text}
          onChangeText={(v) => {
            setText(v);
            if (v) onTyping?.();
          }}
          placeholder={t(lang, 'placeholder')}
          placeholderTextColor={colors.sub}
          onSubmitEditing={submit}
          returnKeyType="send"
          multiline
          blurOnSubmit // web(react-native-web)은 submitBehavior 미지원
        />
        <Pressable
          onPress={submit}
          disabled={!text.trim()}
          style={[styles.send, !text.trim() && styles.sendOff]}
          accessibilityRole="button"
          accessibilityLabel={t(lang, 'a11ySend')}
          accessibilityState={{ disabled: !text.trim() }}
        >
          <SendIcon size={20} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 6,
    paddingVertical: 8,
    gap: 4,
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  tool: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  input: {
    flex: 1,
    maxHeight: 120,
    minHeight: 44,
    paddingHorizontal: 16,
    paddingTop: 11,
    paddingBottom: 11,
    borderRadius: radius.input,
    backgroundColor: colors.bg,
    fontFamily: font,
    fontSize: size.body,
    color: colors.text,
  },
  send: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendOff: { opacity: 0.35 },
  panel: { maxHeight: 200, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, backgroundColor: colors.surface },
  grid: { flexDirection: 'row', flexWrap: 'wrap', padding: 8, gap: 4 },
  cell: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  textCell: { width: 'auto', paddingHorizontal: 12, backgroundColor: colors.bg },
  emoji: { fontSize: 26 },
  textEmo: { fontFamily: font, fontSize: size.small, color: colors.text },
});
