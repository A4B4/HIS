import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, FlatList, Keyboard, KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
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
  // 앱(Android·iOS)은 app.json expo-font 플러그인으로 빌드에 넣음. 웹 미리보기만 실행 중에 불러옴
  useFonts(Platform.OS === 'web' ? { Nunito: require('@expo-google-fonts/nunito/400Regular/Nunito_400Regular.ttf') } : {});
  return (
    <>
      <Main key={epoch} onRestored={() => setEpoch((n) => n + 1)} />
      {intro && <Intro lang={detectLang()} onDone={endIntro} />}
    </>
  );
}

function Main({ onRestored }: { onRestored: () => void }) {
  const { settings, loaded, patch, lang, name } = useSettings();
  const [screen, setScreen] = useState<'chat' | 'settings' | 'calendar'>('chat');
  const close = useCallback(() => setScreen('chat'), []);
  const [model, setModel] = useState<ModelStatus>('missing');
  const [modelChecked, setModelChecked] = useState(!llmSupported());

  useEffect(() => {
    if (llmSupported())
      modelStatus()
        .then(setModel)
        .catch(() => {})
        .finally(() => setModelChecked(true));
  }, []);

  // Android 뒤로 가기: 설정·캘린더면 대화로 (없으면 앱이 바로 꺼짐)
  useEffect(() => {
    if (screen === 'chat') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => (close(), true));
    return () => sub.remove();
  }, [screen, close]);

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

  // 대화 목록은 거꾸로(inverted): 최신 말풍선부터 그려 긴 대화(최대 500개)도 바로 맨 아래에서 열림 — 예전엔 처음부터 다 그린 뒤 scrollToEnd
  // 맨 아래(120px 이내)를 보고 있을 때만 새 말풍선을 따라감(maintainVisibleContentPosition), 지난 대화를 볼 땐 제자리
  const listRef = useRef<FlatList<Msg>>(null);
  const toEnd = () => listRef.current?.scrollToOffset({ offset: 0, animated: true });
  const data = useMemo(() => [...msgs].reverse(), [msgs]);
  const renderItem = useCallback(
    ({ item, index }: { item: Msg; index: number }) => {
      const i = msgs.length - 1 - index; // 원래 순서의 위치
      // View 하나로 감쌈: 거꾸로 목록의 칸은 column-reverse라 Fragment면 날짜 구분선이 말풍선 아래로 감
      return (
        <View>
          {needsDateDivider(msgs, i) && <DateDivider label={fmtDate(lang, item.ts)} />}
          <Bubble msg={item} lang={lang} first={isFirstInGroup(msgs, i)} showTime={showTime(msgs, i)} onLongPress={toggleLike} />
        </View>
      );
    },
    [msgs, lang, toggleLike],
  );

  // 키보드가 올라오면 마지막 대화가 보이게
  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidShow', toEnd);
    return () => sub.remove();
  }, []);

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <StatusBar style="dark" />
        <ChatHeader name={name} lang={lang} onSettings={() => setScreen('settings')} onCalendar={() => setScreen('calendar')} />
        {/* Android도 padding: 엣지투엣지(SDK 기본)에선 시스템 adjustResize가 화면을 줄여주지 않아 키보드가 대화를 덮음 */}
        <KeyboardAvoidingView style={styles.chat} behavior="padding">
          {noticeKey && <Notice text={t(lang, noticeKey).replace('{name}', name)} busy={noticeKey !== 'noticeNoModel'} />}
          <FlatList
            ref={listRef}
            inverted
            data={data}
            keyExtractor={(m) => m.id}
            renderItem={renderItem}
            maintainVisibleContentPosition={{ minIndexForVisible: 0, autoscrollToTopThreshold: 120 }}
            initialNumToRender={20}
            windowSize={11}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.list}
            ListHeaderComponent={typing ? <Typing /> : null}
          />
          <InputBar
            lang={lang}
            onSend={(text) => {
              toEnd(); // 지난 대화를 보다가 보내도 맨 아래로
              send(text);
            }}
            onTyping={compose}
            frequent={frequent}
          />
        </KeyboardAvoidingView>
        {screen !== 'chat' && (
          <View style={StyleSheet.absoluteFill}>
            <SafeAreaView style={styles.page} edges={['top', 'bottom']}>
              {screen === 'settings' ? (
                <SettingsScreen
                  settings={settings}
                  lang={lang}
                  defaultName={DEFAULT_NAMES[lang]}
                  onChange={patch}
                  onClearChat={clear}
                  onClose={close}
                  onModelChanged={setModel}
                  onRestored={onRestored}
                />
              ) : (
                <CalendarScreen lang={lang} name={name} onClose={close} />
              )}
            </SafeAreaView>
          </View>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface }, // 머리·입력창(흰색)과 상태 표시줄·홈 표시줄 영역을 이어 줌
  chat: { flex: 1, backgroundColor: colors.bg },
  page: { flex: 1, backgroundColor: colors.bg },
  list: { paddingVertical: 12 },
});
