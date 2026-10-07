// 반복 '틀' 감지 (automaton loop-detector 참고: 경고 → 무시하면 강제). 같은 문장 반복(guard.dropRepeats)과 달리
// 답장마다 같은 첫마디("헐 …", "그랬구나 …")나 같은 끝말("… 궁금해")로 찍어 내는 말버릇을 잡는다.
// 2번 연속 → 이번 답장 지침에 경고, 3번 연속(경고를 무시함) → 이번 답장에서 코드로 뺌.
// 말투 이탈(존댓말·"당신" — 페르소나가 흐려지는 초기 신호, 진단 4차)도 최근 3답장 중 2번이면 경고.
import type { Lang } from '../i18n';
import type { Msg } from '../logic';

export interface LoopCheck {
  hints: string[]; // 판단 블록에 넣을 경고 (영어 — gapHint와 같은 방식)
  head?: string; // 3연속 첫마디 → 이번 답장에서 뺌
  tail?: string; // 3연속 끝말 → 이번 답장의 마지막 문장을 뺌
  drift: boolean;
}

// 최근 남친 답장 (연속 말풍선 = 답장 하나), 오래된 것부터
export function lastReplies(history: Msg[], n = 3): string[] {
  const out: string[] = [];
  let prev: Msg | undefined;
  for (const m of history.slice(-30)) {
    if (m.sender === 'bf') {
      if (prev?.sender === 'bf') out[out.length - 1] += `\n${m.text}`;
      else out.push(m.text);
    }
    prev = m;
  }
  return out.slice(-n);
}

const word = (w: string | undefined) => (w ?? '').replace(/[^\p{L}\p{N}]/gu, '').replace(/[ㅎㅋㅠㅜ]+$/u, '');
const words = (t: string) => t.split(/\s+/).map(word).filter(Boolean);
export const headOf = (t: string) => words(t)[0] ?? '';
export const tailOf = (t: string) => words(t).slice(-1)[0] ?? '';

const FORMAL: Partial<Record<Lang, RegExp>> = {
  ko: /(어요|아요|에요|예요|해요|네요|게요|래요|대요|까요|세요|죠|니다|습니까)[\s.!?~…ㅎㅠ\p{Extended_Pictographic}]*$|당신/mu,
  ja: /(です|ます|ません|でしょう)[\s。！？!?…]*$/mu,
};
export const drifted = (t: string, lang: Lang) => !!FORMAL[lang]?.test(t);

// skip: 반복돼도 괜찮은 첫마디 (그녀 이름 부르기 — callNameLine이 시킴)
export function loopCheck(history: Msg[], lang: Lang, skip: string[] = []): LoopCheck {
  const r = lastReplies(history, 3);
  const hints: string[] = [];
  const same = (f: (t: string) => string, n: number) => {
    if (r.length < n) return '';
    const k = f(r[r.length - 1]);
    return k.length >= 1 && !skip.includes(k) && r.slice(-n).every((t) => f(t) === k) ? k : '';
  };
  const head = same(headOf, 3);
  const tail = same(tailOf, 3);
  const head2 = head || same(headOf, 2);
  const tail2 = tail || same(tailOf, 2);
  if (head2) hints.push(`your last replies all started with "${head2}" — start differently this time`);
  if (tail2) hints.push(`your last replies all ended with "${tail2}" — end differently this time`);
  const drift = r.slice(-3).filter((t) => drifted(t, lang)).length >= 2;
  if (drift) hints.push(lang === 'ja' ? 'you slipped into polite speech — talk casually like her boyfriend (タメ口)' : 'you slipped into formal speech — talk casually like her boyfriend (반말, never 당신)');
  return { hints, ...(head ? { head } : {}), ...(tail ? { tail } : {}), drift };
}

// 경고를 무시하고 또 같은 틀이면 뺌. 남는 내용이 없으면 그대로
export function breakLoop(text: string, c: LoopCheck): string {
  let t = text;
  if (c.head && headOf(t) === c.head) {
    const rest = t.replace(/^\s*\S+[\s,.!~…]*/u, '');
    if (/[\p{L}\p{N}]{2}/u.test(rest)) t = rest;
  }
  if (c.tail && tailOf(t) === c.tail) {
    const lines = t.split(/(?<=[.!?。！？…~])\s+|\n+/).filter((x) => x.trim());
    let k = lines.length - 1;
    while (k > 0 && !/[\p{L}\p{N}]/u.test(lines[k])) k--; // 끝 이모지 줄은 건너뜀
    if (k >= 1) t = [...lines.slice(0, k), ...lines.slice(k + 1)].join('\n');
  }
  return t;
}
