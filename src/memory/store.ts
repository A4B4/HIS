// 장기 기억 저장·실행 (기기 안 JSON 파일, kv.ts). 서버 없음. 로직은 logic.ts / reflect.ts.
import type { Engine } from '../engine';
import type { Lang } from '../i18n';
import type { Msg } from '../logic';
import type { MbtiType } from '../persona';
import prompts from '../prompts.json';
import * as kv from '../kv';
import { emptyStore, mergeMemories, type MemoryStore } from './logic';
import { buildReflectMessages, parseReflection, pendingMsgs } from './reflect';

const KEY = 'fbf.memory.v1';
const MIN_PENDING = 2;

export async function loadMemory(): Promise<MemoryStore> {
  try {
    const raw = await kv.getItem(KEY);
    return raw ? { ...emptyStore(), ...(JSON.parse(raw) as MemoryStore) } : emptyStore();
  } catch {
    return emptyStore();
  }
}

export async function saveMemory(s: MemoryStore): Promise<void> {
  try {
    await kv.setItem(KEY, JSON.stringify(s));
  } catch {}
}

export async function clearMemory(): Promise<void> {
  await saveMemory(emptyStore());
}

export async function markAsked(id: string, now = Date.now()): Promise<void> {
  const s = await loadMemory();
  await saveMemory({ ...s, items: s.items.map((m) => (m.id === id ? { ...m, askedAt: now } : m)) });
}

let running = false;

// 밀린 대화 돌아보기. 성공 시 저장소 갱신 후 true. 답장이 시작되면 llm.ts가 중단시킴 → 다음 기회에 다시.
export async function reflectPending(engine: Engine, msgs: Msg[], lang: Lang, type: MbtiType, name: string): Promise<boolean> {
  if (running || !engine.structured) return false;
  running = true;
  try {
    const store = await loadMemory();
    const pending = pendingMsgs(msgs, store);
    if (pending.length < MIN_PENDING) return false;
    const raw = await engine.structured(buildReflectMessages(pending, store, lang, type, name), prompts.reflect_schema, { nPredict: 400, background: true });
    const ex = parseReflection(raw);
    if (!ex) return false;
    const now = Date.now();
    const latest = await loadMemory(); // 생성 중 바뀐 것(안부 표시 등) 반영
    await saveMemory({ ...mergeMemories(latest, ex, now), reflectedUpTo: pending[pending.length - 1].ts });
    return true;
  } catch {
    return false;
  } finally {
    running = false;
  }
}
