// 폰을 쓰지 않을 때 기억 정리: Android WorkManager(expo-background-task)가 앱이 꺼져 있어도 주기적으로 깨운다.
// 모델 가중치 학습이 아니라 밀린 대화 돌아보기(reflect) 1회. 실행 시각·횟수는 OS가 결정(배터리 최적화), 최소 간격 6시간.
// 앱을 쓰는 중엔 useChat의 유휴 타이머가 같은 일을 함 → 여기는 놓친 분량을 메우는 보조.
// index.ts에서 가장 먼저 import해야 함 (TaskManager.defineTask는 전역 범위에서 정의).
import { AppState, Platform } from 'react-native';
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { detectLang } from '../i18n';
import { createLlamaEngine, unloadLlm } from '../llm';
import { modelStatus } from '../model';
import { DEFAULT_NAMES, setHerName } from '../persona';
import { loadMsgs, loadSettings } from '../storage';
import { reflectPending } from './store';

export const REFLECT_TASK = 'his-memory-reflect';
const native = Platform.OS === 'android' || Platform.OS === 'ios';

if (native) {
  TaskManager.defineTask(REFLECT_TASK, async () => {
    try {
      if ((await modelStatus()) !== 'ready') return BackgroundTask.BackgroundTaskResult.Success;
      const s = await loadSettings();
      const lang = s.lang === 'auto' ? detectLang() : s.lang;
      const name = s.bfName.trim() || DEFAULT_NAMES[lang];
      setHerName(s.userName); // 앱과 같은 system 프롬프트 (KV 캐시 앞부분 일치)
      await reflectPending(createLlamaEngine(() => name), await loadMsgs(), lang, s.type, name);
      if (AppState.currentState !== 'active') await unloadLlm(); // 메모리 반환
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch {
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
}

export async function registerReflectTask(): Promise<void> {
  if (!native) return;
  try {
    if ((await BackgroundTask.getStatusAsync()) !== BackgroundTask.BackgroundTaskStatus.Available) return;
    if (await TaskManager.isTaskRegisteredAsync(REFLECT_TASK)) return;
    await BackgroundTask.registerTaskAsync(REFLECT_TASK, { minimumInterval: 6 * 60 });
  } catch {}
}
