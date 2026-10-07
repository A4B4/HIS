// 진단 파일 내보내기 (테스트용): 기기 정보 + 실측 속도 + 턴별 기록 + 최근 대화 → JSON 파일 → 공유(Drive·메일 등)로 개발자에게 전달.
// 대화 내용이 포함되므로 그녀(테스터)가 직접 버튼을 눌러야만 만들어짐.
import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import prompts from './prompts.json';
import { getPerf, stats } from './llm';
import { MODEL, modelStatus, embedReady, modelFileName } from './model';
import { loadTrace } from './trace';
import { loadLessons, loadMsgs, loadSettings } from './storage';
import { loadMemory } from './memory/store';
import { getTier, tierLog } from './agent/DeviceTier';

export async function exportDiagnostics(): Promise<void> {
  const msgs = await loadMsgs();
  const mem = await loadMemory();
  const trace = await loadTrace();
  const data = {
    exportedAt: new Date().toISOString(),
    prompt: prompts.version,
    device: { os: Platform.OS, version: Platform.Version, constants: (Platform as unknown as { constants?: object }).constants },
    model: { name: MODEL.name, file: await modelFileName(), status: await modelStatus(), embed: await embedReady() },
    userName: (await loadSettings()).userName, // 이름 부르기 확인용
    perf: getPerf(),
    stats,
    trace,
    tier: { now: getTier(), log: tierLog() }, // 기기 티어 전환 기록 (발열·배터리)
    recallPrecision: precision(trace), // 꺼낸 기억 중 답장에 쓰인 수 / 꺼낸 수 (최근 100턴)
    memory: { items: mem.items.length, open: mem.items.filter((m) => m.kind === 'thread' && m.open).length, list: mem.items.map((m) => `${m.kind}:${m.key} — ${m.text}${m.recalled ? ` (${m.used ?? 0}/${m.recalled})` : ''}`) },
    lessons: await loadLessons(), // 자기 교정 기억 (그녀가 불만을 보인 종류·횟수)
    chat: msgs.slice(-150).map((m) => ({ t: new Date(m.ts).toISOString(), s: m.sender, text: m.text, ...(m.liked ? { liked: true } : {}), ...(m.proactive ? { proactive: true } : {}) })),
  };
  const d = new Date();
  const path = `${FileSystem.cacheDirectory}HIS-diag-${d.getMonth() + 1}${String(d.getDate()).padStart(2, '0')}-${d.getHours()}${String(d.getMinutes()).padStart(2, '0')}.json`;
  await FileSystem.writeAsStringAsync(path, JSON.stringify(data, null, 1));
  try {
    await Sharing.shareAsync(path, { mimeType: 'application/json', dialogTitle: 'HIS diagnostics' });
  } finally {
    await FileSystem.deleteAsync(path, { idempotent: true });
  }
}

function precision(trace: { recall?: string }[]): string | undefined {
  let used = 0;
  let total = 0;
  for (const t of trace) {
    const [u, n] = (t.recall ?? '').split('/').map(Number);
    if (n) [used, total] = [used + u, total + n];
  }
  return total ? `${used}/${total}` : undefined;
}
