// ♡ 표시한 답장 → 개인 예시 대화 [그녀 말, 남친 답]. 순수 함수 (저장은 storage.ts).
import type { Lang } from './i18n';
import type { Msg } from './logic';

export interface Favorite {
  id: string; // ♡ 표시한 남친 말풍선 id
  lang: Lang;
  user: string;
  reply: string;
}

export const MAX_FAVORITES = 20;

// 말풍선 하나에 ♡ → 그 말풍선이 속한 연속 답장 묶음 + 바로 앞 그녀의 연속 메시지 묶음
export function favoriteFrom(msgs: Msg[], id: string, lang: Lang): Favorite | null {
  const i = msgs.findIndex((m) => m.id === id);
  if (i < 0 || msgs[i].sender !== 'bf' || msgs[i].proactive) return null;
  let a = i;
  let b = i;
  while (a > 0 && msgs[a - 1].sender === 'bf') a--;
  while (b + 1 < msgs.length && msgs[b + 1].sender === 'bf') b++;
  let u = a;
  while (u > 0 && msgs[u - 1].sender === 'me') u--;
  if (u === a) return null; // 선톡처럼 앞에 그녀 말이 없으면 예시로 못 씀
  const join = (list: Msg[]) => list.map((m) => m.text).join('\n');
  return { id, lang, user: join(msgs.slice(u, a)), reply: join(msgs.slice(a, b + 1).filter((m) => !m.proactive)) }; // 늦게 도착한 선톡 말풍선 제외
}

export function toggleFavorite(list: Favorite[], msgs: Msg[], id: string, lang: Lang): Favorite[] {
  if (list.some((f) => f.id === id)) return list.filter((f) => f.id !== id);
  const f = favoriteFrom(msgs, id, lang);
  return f ? [...list, f].slice(-MAX_FAVORITES) : list;
}

export function shotsByLang(list: Favorite[]): Partial<Record<Lang, string[][]>> {
  const out: Partial<Record<Lang, string[][]>> = {};
  for (const f of list) (out[f.lang] ??= []).push([f.user, f.reply]);
  return out;
}
