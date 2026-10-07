// LLM 입력 메시지 구성 (순수 함수, 테스트 가능).
import type { Lang } from './i18n';
import type { Msg } from './logic';
import { shotsFor, systemPrompt, type MbtiType } from './persona';
import { looksGarbled, stripSpecial } from './guard';

export type ChatMsg = { role: 'system' | 'user' | 'assistant'; content: string };

export const HISTORY = 24; // 최근 말풍선 수 (최소) — 대화를 더 길게 기억 (12 → 24)
export const STEP = 24; // 창 시작점을 24개 단위로만 옮김 → 여러 턴 동안 프롬프트 앞부분이 같아 KV 캐시 재사용
// 실측(S25 Ultra): 매 턴 1칸씩 밀면 대화 전체(400~500토큰) 재계산 → 프롬프트만 11~17초 / 8개 단위였을 땐 창이 옮겨질 때마다
// ~1,000토큰 재계산으로 그 턴만 30~40초(진단 8차 60턴 중 4회) → 24개 단위로 3배 덜 자주, 평소 턴은 새 말만 계산이라 같음
const MAX_CHARS = 2400; // 창 안 글자 상한 — 긴 메시지가 많아도 n_ctx(4096) 안에 (system·대응표 ~1,500토큰 + 답장 여유)

export function historyWindow(history: Msg[]): Msg[] {
  let start = Math.max(0, Math.floor((history.length - HISTORY) / STEP) * STEP);
  // 글자가 너무 많으면 12개씩 더 잘라냄 (내용으로만 정해져서 다음 턴에도 같은 시작점 → 캐시 유지)
  const chars = (from: number) => history.slice(from).reduce((n, m) => n + m.text.length, 0);
  while (history.length - start > 12 && chars(start) > MAX_CHARS) start += 12;
  return history.slice(start);
}

// 화면의 연속 말풍선을 한 턴으로 합치고, user/assistant가 번갈아 나오게 정리.
export function buildMessages(history: Msg[], lang: Lang, type: MbtiType, name: string, note?: string): ChatMsg[] {
  const turns: ChatMsg[] = [];
  for (const m of historyWindow(history)) {
    const text = stripSpecial(m.text);
    if (!text.trim() || looksGarbled(text, lang)) continue; // 깨진·빈 말풍선은 모델에 다시 넣지 않음 (넣으면 깨진 말투를 따라 함)
    const role = m.sender === 'me' ? 'user' : 'assistant';
    const last = turns[turns.length - 1];
    if (last?.role === role) last.content += `\n${text}`;
    else turns.push({ role, content: text });
  }
  while (turns[0]?.role === 'assistant') turns.shift(); // 선톡으로 시작하면 템플릿이 거부할 수 있음
  note = note && stripSpecial(note); // 기억·캘린더 글도 그녀가 쓴 것
  if (note) {
    // 상황 안내는 마지막 user 턴으로 넣어 생성 차례를 모델에게 넘긴다
    const last = turns[turns.length - 1];
    if (last?.role === 'user') last.content += `\n\n${note}`;
    else turns.push({ role: 'user', content: note });
  }
  const shots = shotsFor(lang).flatMap(([u, a]) => [
    { role: 'user' as const, content: u },
    { role: 'assistant' as const, content: a },
  ]);
  return [{ role: 'system', content: systemPrompt(lang, type, name) }, ...shots, ...turns];
}
