import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { colors, radius } from '../theme';
import { SendIcon } from '../icons';

export function InputBar({ placeholder, onSend, onTyping }: { placeholder: string; onSend: (text: string) => void; onTyping?: () => void }) {
  const [text, setText] = useState('');
  const submit = () => {
    if (!text.trim()) return;
    onSend(text);
    setText('');
  };
  return (
    <View style={styles.bar}>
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
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'flex-end', padding: 8, gap: 8 },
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
});
