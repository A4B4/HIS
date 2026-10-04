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
  isFirstInGroup,
  needsDateDivider,
  showTime,
  splitIntoBubbles,
  timeSlot,
  type Msg,
} from './src/logic';
import { firstTalk } from './src/persona';
import { mockEngine } from './src/engine';
import { createLlamaEngine, llmSupported, stats } from './src/llm';
import { modelStatus, type ModelStatus } from './src/model';
import { finalizeReply } from './src/guard';
import { planPacing, remainingThink } from './src/pacing';
import { defaultSettings, loadMsgs, loadSettings, saveMsgs, saveSettings, type Settings } from './src/storage';
import { Bubble } from './src/components/Bubble';
import { Typing } from './src/components/Typing';
import { DateDivider } from './src/components/DateDivider';
import { SettingsScreen } from './src/components/SettingsScreen';
import { AvatarIcon, GearIcon, SendIcon } from './src/icons';

const BF_NAME = { ko: '하준', en: 'Ethan', ja: '湊' };
const uid = () => Math.random().toString(36).slice(2);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const SILENCE_MS = 3 * 60 * 60 * 1000; // 3시간 무응답 시 선톡

export default function App() {
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [showSettings, setShowSettings] = useState(false);
  const lang: Lang = settings.lang === 'auto' ? detectLang() : settings.lang;
  const name = settings.bfName.trim() || BF_NAME[lang];
  const [model, setModel] = useState<ModelStatus>('missing');
  const nameRef = useRef(name);
  nameRef.current = name;
  // 모델 준비 시 온디바이스 엔진, 아니면 목업(웹 프리뷰·모델 미설치)
  const engine = useMemo(
    () => (llmSupported() && model === 'ready' ? createLlamaEngine(() => nameRef.current) : mockEngine),
    [model],
  );
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const busy = useRef(false);
  const listRef = useRef<FlatList<Msg>>(null);

  const push = useCallback((m: Msg) => setMsgs((prev) => [...prev, m]), []);

  // 말풍선 연타 출력. 호흡(타이핑 시간·간격)은 사용자 메시지 분위기에 맞춤 (src/pacing.ts)
  const sendBursts = useCallback(
    async (text: string, userText = '') => {
      const parts = splitIntoBubbles(text);
      const plan = planPacing(userText, parts);
      for (let i = 0; i < parts.length; i++) {
        setTyping(true);
        await wait(plan.typing[i]);
        setTyping(false);
        push({ id: uid(), sender: 'bf', text: parts[i], ts: Date.now() });
        await wait(plan.gaps[i]);
      }
    },
    [push],
  );

  // 로드 + 시간 인지 선톡
  useEffect(() => {
    Promise.all([loadMsgs(), loadSettings()]).then(async ([saved, st]) => {
      setMsgs(saved);
      setSettings(st);
      const l = st.lang === 'auto' ? detectLang() : st.lang;
      const last = saved[saved.length - 1];
      if (!last || Date.now() - last.ts > SILENCE_MS) {
        busy.current = true;
        await wait(700);
        await sendBursts(firstTalk[timeSlot()][l].join('\n'));
        busy.current = false;
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    saveMsgs(msgs);
  }, [msgs]);

  useEffect(() => {
    if (llmSupported()) modelStatus().then(setModel).catch(() => {});
  }, []);

  const updateSettings = (st: Settings) => {
    setSettings(st);
    saveSettings(st);
  };

  const onSend = async () => {
    const text = input.trim();
    if (!text) return;
    setInput('');
    const mine: Msg = { id: uid(), sender: 'me', text, ts: Date.now() };
    const history = [...msgs, mine];
    push(mine);
    if (busy.current) return;
    busy.current = true;
    const pre = planPacing(text, []);
    await wait(pre.read);
    setMsgs((prev) => prev.map((m) => (m.sender === 'me' ? { ...m, read: true } : m)));
    const t0 = Date.now();
    const reply = finalizeReply(text, await engine.reply(history, lang, settings.type).catch((e) => {
        stats.lastError = String(e?.message ?? e); // 설정 > AI 모델에 표시
        return mockEngine.reply(history, lang, settings.type);
      }), lang);
    await wait(remainingThink(pre, Date.now() - t0)); // 생성 시간은 고민 시간에서 차감
    await sendBursts(reply, text);
    busy.current = false;
  };

  const data = useMemo(() => msgs, [msgs]);

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <StatusBar style="dark" />
        <View style={styles.header}>
          <AvatarIcon size={32} />
          <Text style={styles.hName} numberOfLines={1}>
            {name}
          </Text>
          <Pressable onPress={() => setShowSettings(true)} hitSlop={12} accessibilityLabel={t(lang, 'settings')}>
            <GearIcon size={20} />
          </Pressable>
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
        {showSettings && (
          <View style={StyleSheet.absoluteFill}>
            <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
              <SettingsScreen
                settings={settings}
                lang={lang}
                defaultName={BF_NAME[lang]}
                onChange={updateSettings}
                onClearChat={() => setMsgs([])}
                onClose={() => setShowSettings(false)}
                onModelChanged={setModel}
              />
            </SafeAreaView>
          </View>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  hName: { flex: 1, fontSize: 16, fontWeight: '700', color: colors.text },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    padding: 8,
    gap: 8,
  },
  input: {
    flex: 1,
    maxHeight: 110,
    minHeight: 40,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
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
