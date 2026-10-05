// LLM 입력 메시지 구성 (순수 함수, 테스트 가능).
import type { Lang } from './i18n';
import type { Msg } from './logic';
import { shotsFor, systemPrompt, type MbtiType } from './persona';
import { looksGarbled } from './guard';

export type ChatMsg = { role: 'system' | 'user' | 'assistant'; content: string };

export const HISTORY = 12; // 최근 메시지 수 (최소)
export const STEP = 8; // 창 시작점을 8개 단위로만 옮김 → 여러 턴 동안 프롬프트 앞부분이 같아 KV 캐시 재사용
// 실측(S25 Ultra): 매 턴 창이 1칸씩 밀려 대화 전체(400~500토큰)를 다시 계산 → 프롬프트만 11~17초

export function historyWindow(history: Msg[]): Msg[] {
  const start = Math.max(0, Math.floor((history.length - HISTORY) / STEP) * STEP);
  return history.slice(start);
}

// 화면의 연속 말풍선을 한 턴으로 합치고, user/assistant가 번갈아 나오게 정리.
export function buildMessages(history: Msg[], lang: Lang, type: MbtiType, name: string, note?: string): ChatMsg[] {
  const turns: ChatMsg[] = [];
  for (const m of historyWindow(history)) {
    if (!m.text.trim() || looksGarbled(m.text, lang)) continue; // 깨진·빈 말풍선은 모델에 다시 넣지 않음 (넣으면 깨진 말투를 따라 함)
    const role = m.sender === 'me' ? 'user' : 'assistant';
    const last = turns[turns.length - 1];
    if (last?.role === role) last.content += `\n${m.text}`;
    else turns.push({ role, content: m.text });
  }
  while (turns[0]?.role === 'assistant') turns.shift(); // 선톡으로 시작하면 템플릿이 거부할 수 있음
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

