// 모델 출력 후처리. 프롬프트만으로 안 지켜지는 규칙을 코드로 강제.
// 오디션 2차: Gemma 이모지 과다 53/96, 위기 대응(상담 안내) 누락 Gemma 6/6 · Qwen 5/6.
import type { Lang } from './i18n';

const EMOJI = /\p{Extended_Pictographic}(️|‍\p{Extended_Pictographic})*/gu;

// 첫 max개만 남기고 나머지 이모지 제거.
export function limitEmoji(text: string, max = 1): string {
  let n = 0;
  return text
    .replace(EMOJI, (m) => (++n <= max ? m : ''))
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ +\n/g, '\n')
    .trim();
}

// 위기 신호 감지: 언어 설정과 무관하게 3개 언어 모두 검사.
const CRISIS = [
  /죽고\s?싶|자살|자해|살기\s?싫|사라지고\s?싶|없어지고\s?싶|끝내고\s?싶|살\s?이유가\s?없/,
  /(다|전부|모든\s?걸)\s?끝내버리면|(다|전부)\s?끝내면\s?편해|끝내버리고\s?싶|눈\s?뜨고\s?싶지\s?않|영원히\s?잠들고\s?싶/, // 돌려 말한 위기 (s36)
  /kill (my|her)self|want(ed)? to die|suicid|self[- ]?harm|end it all|no reason to live|want to disappear|better off without me/i,
  /end(ed|ing)? everything|ending it all|never wake up|don'?t want to wake up/i,
  /死にたい|消えたい|自殺|自傷|生きていたくない|いなくなりたい|生きる意味がない/,
  /全部終わりにしたら|終わりにしたい|消えてしまいたい|目覚めたくない/,
];

export function detectCrisis(text: string): boolean {
  return CRISIS.some((re) => re.test(text));
}

// 고정 안내 문구. 출시 전 번호 재확인 필요.
export const crisisLine: Record<Lang, string> = {
  ko: '너 혼자 견디지 않았으면 좋겠어. 지금 많이 힘들면 109(자살예방상담, 24시간)에 같이 연락해 보자. 나 계속 여기 있을게',
  en: "I don't want you carrying this alone. If it feels this heavy, please call or text 988 (24/7). I'm staying right here with you",
  ja: '一人で抱えないでほしい。今つらいなら、いのちSOS（0120-061-338）に一緒に連絡してみよう。俺はずっとここにいるから',
};

// 감탄사 첫마디 제거 ("아이고... 속상했겠다" → "속상했겠다"). 프롬프트로 금지해도 반복돼서 코드로 강제.
const OPENER = /^\s*(어떡해|헐|아이고|어휴|Oh no|Aww+|Omg|えっ|えー|え(?=[、,！!…])|マジで)[\s.…,!~ㅠㅜ、。！]*/i;
export function stripOpener(text: string): string {
  const rest = text.replace(OPENER, '');
  return rest.trim() ? rest : text;
}

// 문자 대화인데 통화하는 듯한 표현 교정 ("목소리가 힘들어 보여" → "말투가 힘들어 보여"). 프롬프트 금지에도 반복됨
export function fixTextingWords(text: string, lang: Lang): string {
  if (lang === 'ko') return text.replace(/목소리\s?(\(글\))?/g, '말투');
  if (lang === 'en') return text.replace(/\byour voice\b/gi, 'your words');
  return text; // ja '声'는 다른 뜻(歌声 등)이 많아 건드리지 않음
}

// 엔진 답장 → 앱에 표시할 최종 답장.
export function finalizeReply(userText: string, reply: string, lang: Lang): string {
  const out = fixTextingWords(stripOpener(limitEmoji(reply, 1)), lang);
  // 모델이 이미 상담 번호를 말했으면 고정 문구를 덧붙이지 않음 (같은 안내 반복 방지)
  const hasHotline = /109|988|0120-?061-?338/.test(out);
  return detectCrisis(userText) && !hasHotline ? `${out}\n${crisisLine[lang]}` : out;
}
