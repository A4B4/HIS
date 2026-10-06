import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, radius } from '../theme';
import { PhotoIcon, SendIcon, SmileIcon } from '../icons';

// 이모티콘 입력판: 그녀가 자주 쓰는 이모지(앞) + 기본 이모지 + 문자 이모티콘. 누르면 입력창 끝에 붙음
// 이모지 모양은 폰 글꼴(삼성 폰이면 삼성 이모지)로 보임. 삼성 키보드의 이모지·이모티콘도 그대로 쓸 수 있음
const BASE_EMOJI = ['🥰', '😊', '🥺', '😂', '😭', '😘', '❤️', '👍', '🙏', '✨', '💪', '😴', '🤔', '😡', '🎉', '🍀'];
const TEXT_EMOTICONS = ['ㅎㅎ', 'ㅋㅋㅋ', 'ㅠㅠ', '^^', '♡', '~', '!!', '헤헤', '흥', '에휴'];

interface Props {
  placeholder: string;
  onSend: (text: string) => void;
  onTyping?: () => void;
  onPhoto?: () => void; // 사진 보내기
  frequent?: string[]; // 그녀가 자주 쓰는 이모지
}

export function InputBar({ placeholder, onSend, onTyping, onPhoto, frequent = [] }: Props) {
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
        {onPhoto && (
          <Pressable onPress={onPhoto} style={styles.tool} accessibilityLabel="photo" hitSlop={6}>
            <PhotoIcon />
          </Pressable>
        )}
        <Pressable onPress={() => setPanel((p) => !p)} style={styles.tool} accessibilityLabel="emoticons" hitSlop={6}>
          <SmileIcon color={panel ? colors.accent : undefined} />
        </Pressable>
        <TextInput
          style={styles.input}
          value={text}
          onChangeText={(v) => {
            setText(v);
            if (v) onTyping?.();
          }}
          placeholder={placeholder}
          placeholderTextColor={colors.sub}
          onSubmitEditing={submit}
          returnKeyType="send"
          multiline
          blurOnSubmit // web(react-native-web)은 submitBehavior 미지원
        />
        <Pressable onPress={submit} style={[styles.send, !text.trim() && { opacity: 0.4 }]} accessibilityLabel="send">
          <SendIcon size={20} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'flex-end', padding: 8, gap: 6 },
  tool: { width: 32, height: 40, alignItems: 'center', justifyContent: 'center' },
  input: {
    flex: 1,
    maxHeight: 110,
    minHeight: 40,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.input,
    backgroundColor: colors.inputBg,
    fontSize: 15,
    color: colors.text,
  },
  send: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  panel: { maxHeight: 190, borderTopWidth: 1, borderTopColor: colors.divider, backgroundColor: colors.inputBg },
  grid: { flexDirection: 'row', flexWrap: 'wrap', padding: 8, gap: 4 },
  cell: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  textCell: { width: 'auto', paddingHorizontal: 10, backgroundColor: colors.bg },
  emoji: { fontSize: 26 },
  textEmo: { fontSize: 15, color: colors.text },
});
