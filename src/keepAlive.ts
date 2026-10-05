// 답장을 만드는 동안만 짧은 포그라운드 서비스(Android 14+ shortService, 최대 3분)로 프로세스를 깨워 둠.
// 그래야 메시지를 보내고 홈으로 나가도 답장 생성·알림이 이어짐. 시작은 앱 화면이 보일 때만 가능(Android 12+ 제한).
// 서비스 알림은 내용 없이 "메시지 준비 중"만. 끝나면 즉시 정지.
import { AppState, Platform } from 'react-native';
import type { Lang } from './i18n';
import { t } from './i18n';
import { stats } from './llm';

const MAX_MS = 170_000; // shortService 3분 제한보다 먼저 정지
let depth = 0;
let release: (() => void) | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

export async function beginKeepAlive(lang: Lang): Promise<void> {
  if (Platform.OS !== 'android') return;
  depth++;
  if (depth > 1) return;
  if (AppState.currentState !== 'active') {
    stats.fgs = 'skipped (background)';
    return;
  }
  try {
    const BackgroundService = (await import('react-native-background-actions')).default;
    if (BackgroundService.isRunning()) return;
    const task = () => new Promise<void>((resolve) => (release = resolve));
    await BackgroundService.start(task, {
      taskName: 'his-reply',
      taskTitle: 'HIS',
      taskDesc: t(lang, 'preparing'),
      taskIcon: { name: 'ic_launcher', type: 'mipmap' },
      foregroundServiceType: ['shortService'],
    });
    timer = setTimeout(() => void stopNow(), MAX_MS);
    stats.fgs = 'on';
  } catch (e) {
    stats.fgs = `error: ${String((e as Error)?.message ?? e)}`; // 진단 파일에 기록
  }
}

async function stopNow() {
  depth = 0;
  if (timer) clearTimeout(timer);
  timer = null;
  release?.();
  release = null;
  try {
    const BackgroundService = (await import('react-native-background-actions')).default;
    if (BackgroundService.isRunning()) await BackgroundService.stop();
  } catch {}
}

export async function endKeepAlive(): Promise<void> {
  if (Platform.OS !== 'android' || depth === 0) return;
  depth--;
  if (depth === 0) await stopNow();
}
