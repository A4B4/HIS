import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Keyboard, KeyboardAvoidingView, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { colors } from './src/theme';
import { detectLang, fmtDate, t } from './src/i18n';
import { isFirstInGroup, needsDateDivider, showTime, type Msg } from './src/logic';
import { DEFAULT_NAMES } from './src/persona';
import { mockEngine } from './src/engine';
import { createLlamaEngine, llmSupported, onLlmPhase, type LlmPhase } from './src/llm';
import { modelStatus, type ModelStatus } from './src/model';
import { useSettings } from './src/hooks/useSettings';
import { useChat } from './src/hooks/useChat';
import { registerReflectTask } from './src/memory/background';
import { Bubble } from './src/components/Bubble';
import { Typing } from './src/components/Typing';
import { DateDivider } from './src/components/DateDivider';
import { ChatHeader } from './src/components/ChatHeader';
import { InputBar } from './src/components/InputBar';
import { Notice } from './src/components/Notice';
import { Intro } from './src/components/Intro';
import { CalendarScreen } from './src/components/CalendarScreen';
import { SettingsScreen } from './src/components/SettingsScreen';

// 백업 복원 시 key를 바꿔 화면 전체를 저장소에서 다시 불러옴
export default function App() {
  const [epoch, setEpoch] = useState(0);
  // 앱을 켤 때 한 번 브랜드 인트로 (백업 복원으로 Main이 다시 그려질 땐 안 나옴). 그동안 Main은 뒤에서 설정·모델을 준비
  const [intro, setIntro] = useState(true);
  const endIntro = useCallback(() => setIntro(false), []);
  return (
    <>
      <Main key={epoch} onRestored={() => setEpoch((n) => n + 1)} />
      {intro && <Intro lang={detectLang()} onDone={endIntro} />}
    </>
  );
}

function Main({ onRestored }: { onRestored: () => void }) {
  const { settings, loaded, update, patch, lang, name } = useSettings();
  const [showSettings, setShowSettings] = useState(false);
  const [showCalendar, setShowCalendar] = useState(false);
  const [model, setModel] = useState<ModelStatus>('missing');
  const [modelChecked, setModelChecked] = useState(!llmSupported());

  useEffect(() => {
    if (llmSupported())
      modelStatus()
        .then(setModel)
        .catch(() => {})
        .finally(() => setModelChecked(true));
  }, []);

  // 모델 준비 시 온디바이스 엔진, 아니면 목업(웹 프리뷰·모델 미설치)
  const nameRef = useRef(name);
  useEffect(() => {
    nameRef.current = name;
  }, [name]);
  const engine = useMemo(
    () => (llmSupported() && model === 'ready' ? createLlamaEngine(() => nameRef.current) : mockEngine),
    [model],
  );

  // 모델 준비되면: 예열(첫 답장 지연 단축) + 유휴 시간 기억 정리 작업 등록
  useEffect(() => {
    if (!loaded || !engine.warm) return;
    engine.warm(lang, settings.type).catch(() => {});
    registerReflectTask();
  }, [loaded, engine, lang, settings.type]);

  const { msgs, typing, send, clear, toggleLike, compose } = useChat({
    ready: loaded && modelChecked, engine, lang, type: settings.type, name, preview: settings.notifPreview,
    userName: settings.userName, askedName: settings.askedName, patch,
  });
  // 공지 띠: 남친을 깨우는 중(예열·불러오기)이면 이유를 알려 줌 — 1.5초 넘게 걸릴 때만 (평소 0.2초면 깜빡이지 않게)
  const [phase, setPhase] = useState<LlmPhase>('idle');
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const off = onLlmPhase((p) => {
      clearTimeout(timer);
      if (p === 'idle') setPhase('idle');
      else timer = setTimeout(() => setPhase(p), 1500);
    });
    return () => {
      clearTimeout(timer);
      off();
    };
  }, []);
  const noticeKey = phase === 'warming' ? 'noticeWarm' : phase === 'loading' ? 'noticeLoad' : llmSupported() && modelChecked && model !== 'ready' ? 'noticeNoModel' : null;

  // 이모티콘 입력판 앞쪽: 그녀가 최근에 자주 쓴 이모지
  const frequent = useMemo(() => {
    const n = new Map<string, number>();
    for (const m of msgs.slice(-300)) if (m.sender === 'me') for (const e of m.text.match(/\p{Extended_Pictographic}(️)?/gu) ?? []) n.set(e, (n.get(e) ?? 0) + 1);
    return [...n.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([e]) => e);
  }, [msgs]);

  const listRef = useRef<FlatList<Msg>>(null);
  // 맨 아래를 보고 있을 때만 새 말풍선에 따라 내려감 — 위로 올려 지난 대화를 볼 때 끌려 내려가지 않게
  // (진단 6차: 말풍선·'입력 중…'이 바뀔 때마다 scrollToEnd → 스크롤이 잘 안 올라감)
  const atBottom = useRef(true);
  const toEnd = () => listRef.current?.scrollToEnd({ animated: true });

  // 키보드가 올라오면 마지막 대화가 보이게
  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidShow', () => {
      atBottom.current = true;
      toEnd();
    });
    return () => sub.remove();
  }, []);

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <StatusBar style="dark" />
        <ChatHeader name={name} settingsLabel={t(lang, 'settings')} onSettings={() => setShowSettings(true)} onCalendar={() => setShowCalendar(true)} />
        {noticeKey && <Notice text={t(lang, noticeKey).replace('{name}', name)} busy={noticeKey !== 'noticeNoModel'} />}
        {/* Android도 padding: 엣지투엣지(SDK 기본)에선 시스템 adjustResize가 화면을 줄여주지 않아 키보드가 대화를 덮음 */}
        <KeyboardAvoidingView style={styles.flex} behavior="padding">
          <FlatList
            ref={listRef}
            data={msgs}
            keyExtractor={(m) => m.id}
            onContentSizeChange={() => atBottom.current && toEnd()}
            onScroll={({ nativeEvent: e }) => {
              atBottom.current = e.contentSize.height - e.contentOffset.y - e.layoutMeasurement.height < 120;
            }}
            scrollEventThrottle={100}
            contentContainerStyle={styles.list}
            renderItem={({ item, index }) => (
              <>
                {needsDateDivider(msgs, index) && <DateDivider label={fmtDate(lang, item.ts)} />}
                <Bubble msg={item} lang={lang} first={isFirstInGroup(msgs, index)} showTime={showTime(msgs, index)} onLongPress={toggleLike} />
              </>
            )}
            ListFooterComponent={typing ? <Typing /> : null}
          />
          <InputBar
            placeholder={t(lang, 'placeholder')}
            onSend={(text) => {
              atBottom.current = true; // 보내면 맨 아래로
              send(text);
            }}
            onTyping={compose}
            frequent={frequent}
          />
        </KeyboardAvoidingView>
        {showSettings && (
          <View style={StyleSheet.absoluteFill}>
            <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
              <SettingsScreen
                settings={settings}
                lang={lang}
                defaultName={DEFAULT_NAMES[lang]}
                onChange={update}
                onClearChat={clear}
                onClose={() => setShowSettings(false)}
                onModelChanged={setModel}
                onRestored={onRestored}
              />
            </SafeAreaView>
          </View>
        )}
        {showCalendar && (
          <View style={StyleSheet.absoluteFill}>
            <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
              <CalendarScreen lang={lang} name={name} onClose={() => setShowCalendar(false)} />
            </SafeAreaView>
          </View>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  list: { paddingBottom: 12 },
});
