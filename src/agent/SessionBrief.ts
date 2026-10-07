// 세션 시작 브리핑 (automaton SOUL.md·세션 요약 참고, 추론 없이 템플릿): 3시간+ 공백 뒤 그녀가 다시 말을 걸면 그 턴에 한 번만
// ① 우리 노트: 함께한 날 · 그녀가 아끼는 사람 · 좋아하는 것 · 결말 안 난 일 (기억에서, 길이 상한)
// ② 지난 대화: 지난 세션 분위기(규칙 지각) + 그녀가 가장 길게 한 말 — 힘들었으면 한 번 안부, 아니면 배경으로만
// 관련 기억 꺼내기(recall)는 지금 말과 겹치는 것만 → 오랜만에 온 "뭐해?"엔 아무것도 안 나옴. 이 노트가 그 빈자리를 채움
import type { Msg } from '../logic';
import type { MemoryKind, MemoryStore } from '../memory/logic';
import { daysTogether } from '../relationship';
import { sense, type Need } from './MomentumSensor';

const GAP = 3 * 3_600_000;
const HEAVY: Need[] = ['crisis', 'space', 'comfort', 'reassurance'];
const MAX = 360;

// 지금 답할 그녀 메시지 묶음이 새 세션의 시작이면 지난 세션 메시지, 아니면 null
export function previousSession(history: Msg[]): Msg[] | null {
  if (history[history.length - 1]?.sender !== 'me') return null;
  let i = history.length - 1; // 지금 묶음의 시작 (공백 너머의 그녀 말은 지난 세션)
  while (i > 0 && history[i - 1].sender === 'me' && history[i].ts - history[i - 1].ts < GAP) i--;
  if (i === 0 || history[i].ts - history[i - 1].ts < GAP) return null;
  let j = i - 1;
  while (j > 0 && history[j].ts - history[j - 1].ts < GAP) j--;
  return history.slice(j, i);
}

const topKeys = (store: MemoryStore, kind: MemoryKind, n: number) =>
  store.items
    .filter((m) => m.kind === kind && !(kind === 'thread' && !m.open))
    .sort((a, b) => b.weight - a.weight || b.seen - a.seen)
    .map((m) => m.key)
    .filter((k, i, all) => all.indexOf(k) === i)
    .slice(0, n);

export function sessionBrief(history: Msg[], store: MemoryStore, since: number | null, now: number): string {
  const prev = previousSession(history);
  if (!prev) return '';
  const people = topKeys(store, 'person', 3);
  const likes = topKeys(store, 'like', 2);
  const open = topKeys(store, 'thread', 2);
  const us = [
    since != null ? `together ${daysTogether(since, now)} days` : '',
    people.length ? `people she cares about: ${people.join(', ')}` : '',
    likes.length ? `she likes: ${likes.join(', ')}` : '',
    open.length ? `still unresolved for her: ${open.join(', ')}` : '',
  ].filter(Boolean).join(' · ');
  const her = prev.filter((m) => m.sender === 'me' && m.text.trim());
  let last = '';
  if (her.length) {
    const heavy = her.filter((m) => HEAVY.includes(sense(m.text).need)).length / her.length >= 0.4;
    const topic = [...her].sort((a, b) => b.text.length - a.text.length)[0].text.replace(/\s+/g, ' ').slice(0, 50);
    const h = Math.round((now - prev[prev.length - 1].ts) / 3_600_000);
    last = heavy
      ? `${h}h ago she was having a hard time ("${topic}") — if it fits, check once how she feels now`
      : `${h}h ago you talked about "${topic}" — background only`;
  }
  return [us && `[Us] ${us}`, last && `[Last time] ${last}`].filter(Boolean).join('\n').slice(0, MAX);
}
