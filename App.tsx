import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { colors, radius } from './src/theme';
import { detectLang, fmtDate, t, type Lang } from './src/i18n';
import {
  burstDelay,
  isFirstInGroup,
  needsDateDivider,
  showTime,
  splitIntoBubbles,
  timeSlot,
  type Msg,
} from './src/logic';
import { firstTalk, type MbtiType } from './src/persona';
import { mockEngine } from './src/engine';
import { loadMsgs, saveMsgs } from './src/storage';
import { Bubble } from './src/components/Bubble';
import { Typing } from './src/components/Typing';
import { DateDivider } from './src/components/DateDivider';
import { BackIcon, LockIcon, SendIcon } from './src/icons';

const BF_NAME = { ko: '하준', en: 'Ethan', ja: '湊' };
const uid = () => Math.random().toString(36).slice(2);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const SILENCE_MS = 3 * 60 * 60 * 1000; // 3시간 무응답 시 선톡

export default function App() {
  const [lang, setLang] = useState<Lang>(detectLang());
  const [type, setType] = useState<MbtiType>('ESFP');
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const busy = useRef(false);
  const listRef = useRef<FlatList<Msg>>(null);

  const push = useCallback((m: Msg) => setMsgs((prev) => [...prev, m]), []);

  // 말풍선 연타 출력
  const sendBursts = useCallback(
    async (text: string) => {
      for (const part of splitIntoBubbles(text)) {
        setTyping(true);
        await wait(burstDelay(part));
        setTyping(false);
        push({ id: uid(), sender: 'bf', text: part, ts: Date.now() });
        await wait(120);
      }
    },
    [push],
  );

  // 로드 + 시간 인지 선톡
  useEffect(() => {
    loadMsgs().then(async (saved) => {
      setMsgs(saved);
      const last = saved[saved.length - 1];
      if (!last || Date.now() - last.ts > SILENCE_MS) {
        busy.current = true;
        await wait(700);
        await sendBursts(firstTalk[timeSlot()][lang].join('\n'));
        busy.current = false;
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    saveMsgs(msgs);
  }, [msgs]);

  const onSend = async () => {
    const text = input.trim();
    if (!text) return;
    setInput('');
    const mine: Msg = { id: uid(), sender: 'me', text, ts: Date.now() };
    const history = [...msgs, mine];
    push(mine);
    if (busy.current) return;
    busy.current = true;
    await wait(600 + Math.random() * 900);
    setMsgs((prev) => prev.map((m) => (m.sender === 'me' ? { ...m, read: true } : m)));
    const reply = await mockEngine.reply(history, lang, type);
    await sendBursts(reply);
    busy.current = false;
  };

  const data = useMemo(() => msgs, [msgs]);

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <StatusBar style="dark" />
        <View style={styles.header}>
          <BackIcon />
          <View style={styles.hCenter}>
            <Text style={styles.hName}>{BF_NAME[lang]}</Text>
            <Text style={styles.hSub}>{t(lang, 'online')}</Text>
          </View>
          <View style={styles.chips}>
            {(['ESFP', 'ENFJ'] as MbtiType[]).map((m) => (
              <Pressable key={m} onPress={() => setType(m)} style={[styles.chip, type === m && styles.chipOn]}>
                <Text style={[styles.chipT, type === m && styles.chipTOn]}>{m}</Text>
              </Pressable>
            ))}
          </View>
        </View>
        <View style={styles.langRow}>
          <LockIcon />
          <Text style={styles.notice}>{t(lang, 'onDevice')}</Text>
          {(['ko', 'en', 'ja'] as Lang[]).map((l) => (
            <Pressable key={l} onPress={() => setLang(l)}>
              <Text style={[styles.lang, lang === l && styles.langOn]}>{l.toUpperCase()}</Text>
            </Pressable>
          ))}
        </View>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <FlatList
            ref={listRef}
            data={data}
            keyExtractor={(m) => m.id}
            onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
            contentContainerStyle={{ paddingBottom: 12 }}
            renderItem={({ item, index }) => (
              <>
                {needsDateDivider(data, index) && <DateDivider label={fmtDate(lang, item.ts)} />}
                <Bubble
                  msg={item}
                  lang={lang}
                  name={BF_NAME[lang]}
                  first={isFirstInGroup(data, index)}
                  showTime={showTime(data, index)}
                />
              </>
            )}
            ListFooterComponent={typing ? <Typing /> : null}
          />
          <View style={styles.inputBar}>
            <TextInput
              style={styles.input}
              value={input}
              onChangeText={setInput}
              placeholder={t(lang, 'placeholder')}
              placeholderTextColor={colors.sub}
              onSubmitEditing={onSend}
              returnKeyType="send"
              multiline
              blurOnSubmit
            />
            <Pressable onPress={onSend} style={[styles.send, !input.trim() && { opacity: 0.4 }]} accessibilityLabel="send">
              <SendIcon size={20} />
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: colors.header,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  hCenter: { flex: 1, marginLeft: 8 },
  hName: { fontSize: 17, fontWeight: '700', color: colors.text },
  hSub: { fontSize: 11, color: colors.accent },
  chips: { flexDirection: 'row', gap: 6 },
  chip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14, borderWidth: 1, borderColor: colors.bubbleMeBorder },
  chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipT: { fontSize: 11, color: colors.sub, fontWeight: '600' },
  chipTOn: { color: '#fff' },
  langRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 6 },
  notice: { fontSize: 11, color: colors.sub, marginRight: 6 },
  lang: { fontSize: 11, color: colors.sub, paddingHorizontal: 4 },
  langOn: { color: colors.accent, fontWeight: '700' },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    padding: 8,
    gap: 8,
    backgroundColor: colors.header,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  input: {
    flex: 1,
    maxHeight: 110,
    minHeight: 40,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
    borderRadius: radius.input,
    backgroundColor: colors.bg,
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
