// 말투 맞추기: 그녀의 최근 메시지 통계(길이·ㅋㅋ·ㅠㅠ·이모지)로 눈에 띄는 특징만 골라 판단 블록에 한 줄 추가.
// 규칙·통계라 비용 0. 메시지가 적으면(8개 미만) 쓰지 않음.
import type { Lang } from './i18n';
import type { Msg } from './logic';
import prompts from './prompts.json';

const SAMPLE = 40;
const MIN = 8;
const LAUGH = /ㅋㅋ|ㅎㅎ|\blol\b|haha|lmao|笑|ｗｗ|ww/i;
const CRY = /ㅠ|ㅜ|😭|🥲|泣/;
const EMOJI = /\p{Extended_Pictographic}/u;

export type Trait = keyof Omit<typeof prompts.style, 'label'>;

export function styleTraits(msgs: Msg[], lang: Lang): Trait[] {
  const her = msgs.filter((m) => m.sender === 'me').slice(-SAMPLE).map((m) => m.text);
  if (her.length < MIN) return [];
  const rate = (re: RegExp) => her.filter((t) => re.test(t)).length / her.length;
  const avg = her.reduce((n, t) => n + [...t].length, 0) / her.length;
  const [short, long] = lang === 'en' ? [30, 110] : [14, 50];
  const out: Trait[] = [];
  if (avg < short) out.push('short');
  else if (avg > long) out.push('long');
  if (rate(LAUGH) >= 0.3) out.push('laugh');
  if (rate(CRY) >= 0.3) out.push('cry');
  const e = rate(EMOJI);
  if (e < 0.05) out.push('no_emoji');
  else if (e >= 0.4) out.push('emoji');
  return out;
}

export function styleNote(msgs: Msg[], lang: Lang): string {
  const t = styleTraits(msgs, lang);
  if (!t.length) return '';
  return `${prompts.style.label[lang]} ${t.map((k) => prompts.style[k][lang]).join(' · ')}`;
}
