// 돌아보기: 대화가 멈췄을 때(앱 사용 중 유휴·백그라운드 작업) 최근 대화에서 기억할 만한 사실을 LLM이 JSON으로 추출.
// 모델 가중치를 바꾸는 학습이 아니라 '기억 정리' → 폰에서 가능한 비용(1회 생성 ~400토큰).
// 답장과 같은 system + few-shot 앞부분을 공유 → 프롬프트 캐시가 깨지지 않음.
import type { ChatMsg } from '../messages';
import type { Lang } from '../i18n';
import type { Msg } from '../logic';
import { shotsFor, systemPrompt, type MbtiType } from '../persona';
import prompts from '../prompts.json';
import { stripSpecial } from '../guard';
import { KINDS, type Extracted, type MemoryStore } from './logic';

const LANG_NAME: Record<Lang, string> = { ko: 'Korean', en: 'English', ja: 'Japanese' };
// 한 번에 돌아볼 최대 메시지: 40 → 24 (진단 8차: 1,117토큰 프롬프트로 앱 켜진 채 88초 CPU — 발열)
// 오래된 것부터 24개씩 → reflectedUpTo가 거기까지만 전진하므로 남은 건 다음 유휴 때 이어서 (잘려 나가는 대화 없음)
const MAX_LINES = 24;

export function pendingMsgs(msgs: Msg[], store: MemoryStore): Msg[] {
  const p = msgs.filter((m) => m.ts > store.reflectedUpTo);
  const first = p.findIndex((m) => m.sender === 'me');
  if (first < 0) return [];
  // 그녀의 첫 말 바로 앞(남친 말 몇 개는 맥락)부터 — 앞쪽이 남친 말뿐이어도 멈추지 않게
  return p.slice(Math.max(0, first - 4), Math.max(0, first - 4) + MAX_LINES);
}

export function buildReflectMessages(pending: Msg[], store: MemoryStore, lang: Lang, type: MbtiType, name: string): ChatMsg[] {
  const known = store.items.filter((m) => !(m.kind === 'thread' && !m.open)).slice(0, 40).map((m) => `${m.kind}:${m.key}`);
  const open = store.items.filter((m) => m.kind === 'thread' && m.open).map((m) => `${m.key} — ${m.text}`);
  const chat = pending.map((m) => `${m.sender === 'me' ? 'She' : 'Me'}: ${m.text.replace(/\n/g, ' ')}`);
  const task = stripSpecial([
    prompts.reflect_instruction.replace(/\{LANG\}/g, LANG_NAME[lang]),
    `KNOWN: ${known.join(', ') || '(none)'}`,
    `OPEN THREADS:\n${open.join('\n') || '(none)'}`,
    `CHAT:\n${chat.join('\n')}`,
  ].join('\n\n'));
  const shots = shotsFor(lang).flatMap(([u, a]) => [
    { role: 'user' as const, content: u },
    { role: 'assistant' as const, content: a },
  ]);
  return [{ role: 'system', content: systemPrompt(lang, type, name) }, ...shots, { role: 'user', content: task }];
}

// 대화 방식·앱에 대한 피드백은 그녀의 삶이 아님 → 기억하지 않음. 열린 고리로 남으면 나중에 "그 일 괜찮아?"로 먼저 물어볼 위험
// (진단 5~7차: "relationship:대화 속도 — 자연스럽게 나타나도록 해"가 계속 남음. reflect 지시만으로는 기존 항목이 안 지워짐)
const CHAT_META = /대화\s?(속도|방식|흐름)|말투|답장|문맥|동문서답|입력\s?중|인공지능|챗봇|자비스|\bAI\b|repl(y|ies)|chatbot|返信|チャット/i;
// 정보 없는 항목도 버림 (진단 1008-1222: "person:헬로 — 헬로", "person:안녕", "person:나 — 죽은 줄 알았다", "person:회사 — 회사다")
const TRIVIAL_KEY = /^(나|너|저|우리|안녕|헬로|할로|하이|me|you|i|hi|hello|hey)$/i;
export const isChatMeta = (m: { key: string; text: string }) =>
  CHAT_META.test(`${m.key} ${m.text}`) || TRIVIAL_KEY.test(m.key.trim()) || m.text.replace(/\s/g, '').length <= 3;
export function dropChatMeta(ex: Extracted): Extracted {
  return { ...ex, memories: ex.memories.filter((m) => !isChatMeta(m)) };
}

// 예시 대화(few-shot)를 그녀 얘기로 착각해 저장하는 것 차단 (실사용: "발표 망쳤어", "남사친 선물"이 기억으로 저장됨)
const bigrams = (s: string) => {
  const t = s.toLowerCase().replace(/\s+/g, '');
  const out = new Set<string>();
  for (let i = 0; i + 1 < t.length; i++) out.add(t.slice(i, i + 2));
  return out;
};
export function dropShotEchoes(ex: Extracted, lang: Lang): Extracted {
  const shots = shotsFor(lang).map(([u]) => bigrams(u));
  const echo = (text: string) => {
    const b = bigrams(text);
    return shots.some((s) => {
      let inter = 0;
      for (const x of b) if (s.has(x)) inter++;
      return inter / Math.max(1, Math.min(b.size, s.size)) >= 0.6;
    });
  };
  return { ...ex, memories: ex.memories.filter((m) => !echo(m.text)) };
}

export function parseReflection(raw: string): Extracted | null {
  try {
    const j = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
    if (!Array.isArray(j.memories) || !Array.isArray(j.resolved)) return null;
    const memories = j.memories
      .filter((m: Record<string, unknown>) => KINDS.includes(m?.kind as never) && typeof m.key === 'string' && typeof m.text === 'string')
      .map((m: Record<string, unknown>) => ({
        kind: m.kind,
        key: String(m.key).slice(0, 20),
        text: String(m.text).slice(0, 80),
        weight: Math.min(3, Math.max(1, Math.round(Number(m.weight) || 1))),
      }));
    return { memories, resolved: j.resolved.filter((r: unknown) => typeof r === 'string') };
  } catch {
    return null;
  }
}
