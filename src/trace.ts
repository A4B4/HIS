// 턴별 진단 기록 (테스트용): 판단·생성·맥락 예산·지연을 최근 100턴까지 보관 → 설정에서 파일로 내보내기(diagnostics.ts).
// 기기 안에만 저장(암호화 kv). 대화 삭제 시 함께 삭제.
export interface TraceEntry {
  ts: number;
  lang: string;
  need: string;
  source: string; // rules | llm
  stance: string;
  directives: string[];
  move?: string; // v10: 이번 턴 할 일 (answer·listen·ask·wrapup) — source 'self'면 모델이 스스로 판단
  judged: boolean; // 이 턴에 LLM 판단 호출
  judgeMs?: number;
  promptTokens?: number;
  promptMs?: number;
  tokPerSec?: number;
  predicted?: number;
  ctx?: string; // 맥락 예산 used/budget -뺀 수
  turnMs: number; // 읽음 후 답장 텍스트 완성까지 (임베딩·판단·생성 포함)
  firstBubbleMs?: number; // 그녀가 보낸 순간 → 첫 말풍선 (타이핑 연출 포함)
  error?: string;
  tier?: string; // 기기 티어 (normal·low·critical)
  recall?: string; // 답장에 쓰인 기억 / 꺼낸 기억
  loop?: string; // 반복 틀 경고·차단
}

const MAX = 100;
let entries: TraceEntry[] = [];
let loaded = false;
const KEY = 'fbf.trace.v1';

async function kv() {
  return import('./kv');
}

export async function loadTrace(): Promise<TraceEntry[]> {
  if (!loaded) {
    loaded = true;
    try {
      const raw = await (await kv()).getItem(KEY);
      if (raw) entries = JSON.parse(raw);
    } catch {}
  }
  return entries;
}

export async function addTrace(e: TraceEntry): Promise<void> {
  await loadTrace();
  entries = [...entries, e].slice(-MAX);
  (await kv()).setItem(KEY, JSON.stringify(entries)).catch(() => {});
}

export async function patchLastTrace(p: Partial<TraceEntry>): Promise<void> {
  if (!entries.length) return;
  entries = [...entries.slice(0, -1), { ...entries[entries.length - 1], ...p }];
  (await kv()).setItem(KEY, JSON.stringify(entries)).catch(() => {});
}

export async function clearTrace(): Promise<void> {
  entries = [];
  (await kv()).removeItem(KEY).catch(() => {});
}
