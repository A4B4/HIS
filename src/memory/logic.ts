// 장기 기억 로직 (순수 함수, 테스트 가능). 저장·실행은 store.ts.
// 돌아보기(reflect.ts)가 대화에서 추출한 사실을 합치고, 답장 때 지금 메시지와 관련 있는 것만 꺼낸다(recall).
// 꺼내기는 규칙 기반(주제어·글자 겹침·중요도·최근성) → 추가 모델·지연 없음. 임베딩 검색은 P4.
import type { Lang } from '../i18n';
import prompts from '../prompts.json';
import { cosine, dequantize, semanticBonus, type VecMap } from './vectors';

export type MemoryKind = 'person' | 'like' | 'dislike' | 'fact' | 'thread' | 'relationship';
export const KINDS: MemoryKind[] = ['person', 'like', 'dislike', 'fact', 'thread', 'relationship'];

export interface Memory {
  id: string;
  kind: MemoryKind;
  key: string; // 주제어 (예: 팀장, 민지, 이직)
  text: string; // 한 문장 (그녀의 언어)
  weight: number; // 1~3 감정적 중요도
  ts: number; // 처음 기록
  seen: number; // 마지막으로 언급/갱신
  open?: boolean; // thread: 아직 결말 안 남
  askedAt?: number; // thread: 먼저 안부 물은 시각
  recalled?: number; // 답장 맥락으로 꺼낸 횟수
  used?: number; // 그중 답장에 실제로 녹아든 횟수 (주제어가 답장에 나옴)
}

export interface MemoryStore {
  items: Memory[];
  reflectedUpTo: number; // 이 시각까지의 메시지는 돌아보기 완료
}

export interface Extracted {
  memories: { kind: MemoryKind; key: string; text: string; weight: number }[];
  resolved: string[];
}

const MAX_ITEMS = 300;
const DAY = 86_400_000;
export const emptyStore = (): MemoryStore => ({ items: [], reflectedUpTo: 0 });

// 모델이 상황을 사람 기억 안에만 적고 고리(thread)를 빠뜨리는 경우 보완 (오디션 mem2: 싸움·이사·약속 펑크 3/8 누락)
const THREAD_CUE =
  /싸웠|싸움|다퉜|연락\s?안|화해|아파|아프|결과|기다|면접|이사|헤어|fight|fought|argu|not talking|moving out|sick|waiting|results|interview|break ?up|喧嘩|けんか|話してない|すっぽか|結果|待って|面接|引っ越|別れ/i;
export function addImpliedThreads(ex: Extracted): Extracted {
  const has = (k: string) => ex.memories.some((m) => m.kind === 'thread' && m.key.trim().toLowerCase() === k.trim().toLowerCase());
  const extra = ex.memories
    .filter((m) => (m.kind === 'person' || m.kind === 'relationship') && THREAD_CUE.test(m.text) && !has(m.key))
    .map((m) => ({ ...m, kind: 'thread' as const }));
  return extra.length ? { ...ex, memories: [...ex.memories, ...extra] } : ex;
}

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
const uid = () => Math.random().toString(36).slice(2, 10);

// 추출 결과 합치기: 같은 종류·주제어면 갱신, 결말 난 고리는 닫음, 오래되고 가벼운 것부터 정리.
export function mergeMemories(store: MemoryStore, ex: Extracted, now: number): MemoryStore {
  const items = store.items.map((m) => ({ ...m }));
  for (const n of addImpliedThreads(ex).memories) {
    const key = n.key.trim();
    const text = n.text.trim();
    if (!key || !text) continue;
    const old = items.find((m) => m.kind === n.kind && norm(m.key) === norm(key));
    if (old) {
      Object.assign(old, { text, weight: Math.max(old.weight, n.weight), seen: now });
      if (n.kind === 'thread') old.open = true;
    } else {
      items.push({ id: uid(), kind: n.kind, key, text, weight: n.weight, ts: now, seen: now, ...(n.kind === 'thread' ? { open: true } : {}) });
    }
  }
  const resolved = ex.resolved.map(norm);
  for (const m of items) if (m.kind === 'thread' && m.open && resolved.includes(norm(m.key))) m.open = false;
  const kept = items.filter((m) => !(m.kind === 'thread' && !m.open && now - m.seen > 30 * DAY));
  kept.sort((a, b) => b.weight - a.weight || b.seen - a.seen);
  return { ...store, items: kept.slice(0, MAX_ITEMS) };
}

// 글자 2-gram (한·일) + 단어(영) 겹침
function grams(s: string): Set<string> {
  const t = s.toLowerCase();
  const out = new Set<string>();
  for (const w of t.match(/[a-z]{4,}/g) ?? []) out.add(w);
  const cjk = t.replace(/[^\p{Script=Hangul}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu, ' ');
  for (const w of cjk.split(' ')) for (let i = 0; i + 1 < w.length; i++) out.add(w.slice(i, i + 2));
  return out;
}

// 주제어 일치: 그대로 포함 3점, 부분 일치(주제어가 "親友のゆき"·"이직 면접"처럼 길 때 핵심어 2글자+ 또는 영단어 4자+) 2.5점 → 중요도 2 이상이면 꺼냄
export function keyMatch(key: string, text: string): number {
  const k = key.toLowerCase().trim();
  const t = text.toLowerCase();
  if (k.length >= 2 && t.includes(k)) return 3;
  for (const w of k.match(/[a-z]{4,}/g) ?? []) if (t.includes(w)) return 2.5;
  const cjk = k.replace(/[^\p{Script=Hangul}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu, ' ');
  for (const w of cjk.split(' ').filter((x) => x.length >= 2))
    for (let n = Math.min(w.length, 4); n >= 2; n--) for (let i = 0; i + n <= w.length; i++) if (t.includes(w.slice(i, i + n))) return n >= 3 ? 3 : 2.5;
  return 0;
}

export function scoreMemory(m: Memory, text: string, now: number): number {
  const keyHit = keyMatch(m.key, text);
  const g = grams(text);
  let overlap = 0;
  for (const x of grams(m.text)) if (g.has(x)) overlap++;
  const age = Math.min((now - m.seen) / (30 * DAY), 1);
  return keyHit + Math.min(overlap, 3) * 0.6 + m.weight * 0.3 + (m.open ? 0.5 : 0) - age * 0.5;
}

// 회상 효과 (automaton retrieval feedback 참고): 꺼낸 기억이 답장에 실제로 쓰였는지 → 자주 쓰이면 앞으로, 4번 넘게 꺼내도 한 번도 안 쓰였으면 뒤로
export const usedIn = (m: Memory, reply: string) => keyMatch(m.key, reply) >= 2.5;
export function recallBonus(m: Memory): number {
  const r = m.recalled ?? 0;
  const u = m.used ?? 0;
  return Math.min(u, 5) * 0.1 - (r >= 4 && u === 0 ? 0.5 : 0);
}
export function noteRecall(store: MemoryStore, recalled: string[], used: string[]): MemoryStore {
  if (!recalled.length) return store;
  return {
    ...store,
    items: store.items.map((m) => (recalled.includes(m.id) ? { ...m, recalled: (m.recalled ?? 0) + 1, used: (m.used ?? 0) + (used.includes(m.id) ? 1 : 0) } : m)),
  };
}

// 지금 메시지와 관련 있는 기억 최대 k개. 주제어가 나오거나 내용이 충분히 겹칠 때만 (억지 회상 방지)
// sem: 임베딩 모델이 있으면 질의 벡터 + 기억 벡터 → 뜻이 비슷하면 가산 ("그 사람" → 팀장)
export function recallMemories(store: MemoryStore, text: string, now: number, k = 3, sem?: { q: number[]; vecs: VecMap }): Memory[] {
  const bonus = (m: Memory) => (sem?.vecs[m.id] ? semanticBonus(cosine(sem.q, dequantize(sem.vecs[m.id].v))) : 0);
  return store.items
    .map((m) => ({ m, s: scoreMemory(m, text, now) + bonus(m) }))
    .filter((x) => x.s >= 3) // 관련성 문턱은 그대로, 순서만 회상 효과로 조정
    .sort((a, b) => b.s + recallBonus(b.m) - (a.s + recallBonus(a.m)))
    .map((x) => x.m)
    .filter((m, i, all) => all.findIndex((o) => o.text === m.text) === i) // 같은 문장(사람+고리로 중복 저장) 한 번만
    .slice(0, k);
}

// 그녀가 자기 자신에 대해 묻거나("난 어떤 사람 같니?", "나에 대해 뭘 알아?", "기억나?") — 단어가 안 겹쳐도
// 그동안 알게 된 그녀를 꺼냄 (진단 8차: 기억 6~10개가 있는데 막연한 답 → "왜 답변 회피하시남")
export const ABOUT_HER = /(나|난|날|내가|나를|나에)\s?(어떤\s?사람|에\s?대해|대해서|얼마나\s?알|누구)|기억\s?(나|해|하니|하냐)\??$|what (do you know|kind of person|have you learned).{0,20}\bme\b|tell me about (myself|me)|私のこと|どんな人/i;
export function recallAboutHer(store: MemoryStore, now: number, k = 5): Memory[] {
  return store.items
    .filter((m) => !(m.kind === 'thread' && !m.open)) // 끝난 일 제외
    .sort((a, b) => b.weight - a.weight || b.seen - a.seen)
    .filter((m, i, all) => all.findIndex((o) => o.text === m.text) === i)
    .slice(0, k)
    .filter((m) => now - m.seen < 120 * DAY);
}

// 기억 블록 (오디션 scripts/build-memory.ts용 — 앱은 ContextBudget.planContext가 같은 형식으로 조립)
export function memoryNote(list: Memory[], lang: Lang): string {
  if (!list.length) return '';
  return [prompts.memory_label[lang], ...list.map((m) => `- ${m.text}`)].join('\n');
}

// 먼저 안부 물을 열린 고리: 하루 이상 언급 없고, 3일 안에 묻지 않은, 중요한 일
export function threadToAsk(store: MemoryStore, now: number): Memory | null {
  const c = store.items.filter(
    (m) => m.kind === 'thread' && m.open && m.weight >= 2 && now - m.seen > 20 * 3_600_000 && now - m.seen < 14 * DAY && (!m.askedAt || now - m.askedAt > 3 * DAY),
  );
  c.sort((a, b) => b.weight - a.weight || b.seen - a.seen);
  return c[0] ?? null;
}

export function threadNote(m: Memory, lang: Lang): string {
  return prompts.thread_note[lang].replace('{text}', m.text.replace(/"/g, "'"));
}
