// 장기 기억 저장·실행 (기기 안 JSON 파일, kv.ts). 서버 없음. 로직은 logic.ts / reflect.ts.
import type { Engine } from '../engine';
import type { Lang } from '../i18n';
import type { Msg } from '../logic';
import type { MbtiType } from '../persona';
import prompts from '../prompts.json';
import * as kv from '../kv';
import { emptyStore, mergeMemories, noteRecall, type MemoryStore } from './logic';
import { buildReflectMessages, dropChatMeta, dropShotEchoes, isChatMeta, parseReflection, pendingMsgs } from './reflect';
import { quantize, staleIds, type VecMap } from './vectors';
import { canReflect } from '../agent/DeviceTier';
import { refreshTier } from '../device';

const KEY = 'fbf.memory.v1';
const MIN_PENDING = 6; // 몇 마디로는 돌아보지 않음 (배터리)
const VKEY = 'fbf.memvec.v1';

export async function loadVectors(): Promise<VecMap> {
  try {
    const raw = await kv.getItem(VKEY);
    return raw ? (JSON.parse(raw) as VecMap) : {};
  } catch {
    return {};
  }
}

// 새로 생기거나 바뀐 기억만 임베딩 (모델 없으면 아무것도 안 함), 지워진 기억의 벡터 정리
export async function updateVectors(engine: Engine, store: MemoryStore): Promise<void> {
  if (!engine.embed) return;
  const vecs = await loadVectors();
  const ids = new Set(store.items.map((m) => m.id));
  for (const id of Object.keys(vecs)) if (!ids.has(id)) delete vecs[id];
  for (const id of staleIds(store.items, vecs)) {
    const m = store.items.find((x) => x.id === id)!;
    const v = await engine.embed(`${m.key}: ${m.text}`, 'passage');
    if (!v) return; // 모델 없음
    vecs[id] = { t: m.text, v: quantize(v) };
  }
  await kv.setItem(VKEY, JSON.stringify(vecs)).catch(() => {});
}

export async function loadMemory(): Promise<MemoryStore> {
  try {
    const raw = await kv.getItem(KEY);
    if (!raw) return emptyStore();
    const s = { ...emptyStore(), ...(JSON.parse(raw) as MemoryStore) };
    return { ...s, items: s.items.filter((m) => !isChatMeta(m)) }; // 예전에 저장된 대화 피드백도 제외 (다음 저장 때 지워짐)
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
  await kv.removeItem(VKEY).catch(() => {});
}

// 캘린더에서 잘못 기억된 것 지우기 → AI 기억에서도 삭제 (그녀가 고치는 기억)
export async function deleteMemory(id: string): Promise<void> {
  const s = await loadMemory();
  await saveMemory({ ...s, items: s.items.filter((m) => m.id !== id) });
}

export async function markAsked(id: string, now = Date.now()): Promise<void> {
  const s = await loadMemory();
  await saveMemory({ ...s, items: s.items.map((m) => (m.id === id ? { ...m, askedAt: now } : m)) });
}

// 이번 답장에 꺼낸 기억 / 실제로 쓰인 기억 기록 (회상 효과)
export async function markRecall(recalled: string[], used: string[]): Promise<void> {
  if (!recalled.length) return;
  await saveMemory(noteRecall(await loadMemory(), recalled, used));
}

let running = false;

// 밀린 대화 돌아보기. 성공 시 저장소 갱신 후 true. 답장이 시작되면 llm.ts가 중단시킴 → 다음 기회에 다시.
export async function reflectPending(engine: Engine, msgs: Msg[], lang: Lang, type: MbtiType, name: string): Promise<boolean> {
  if (running || !engine.structured) return false;
  running = true;
  try {
    await refreshTier();
    if (!canReflect()) return false; // 뜨겁거나 배터리 부족 → 미룸 (대화는 reflectedUpTo 뒤에 그대로 남아 다음에 이어서)
    const store = await loadMemory();
    const pending = pendingMsgs(msgs, store);
    if (pending.length < MIN_PENDING) return false;
    const raw = await engine.structured(buildReflectMessages(pending, store, lang, type, name), prompts.reflect_schema, { nPredict: 256, background: true });
    const parsed = parseReflection(raw);
    if (!parsed) return false;
    const ex = dropChatMeta(dropShotEchoes(parsed, lang));
    const now = Date.now();
    const latest = await loadMemory(); // 생성 중 바뀐 것(안부 표시 등) 반영
    const merged = { ...mergeMemories(latest, ex, now), reflectedUpTo: pending[pending.length - 1].ts };
    await saveMemory(merged);
    await updateVectors(engine, merged).catch(() => {}); // 의미 검색용 (선택)
    return true;
  } catch {
    return false;
  } finally {
    running = false;
  }
}
