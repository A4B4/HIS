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
const OPENER = /^\s*(어떡해|헐|아이고|어휴|응(?=[.,!]\s)|웅(?=[.,!]\s)|Oh no|Aww+|Omg|えっ|えー|え(?=[、,！!…])|マジで)[\s.…,!~ㅠㅜ、。！]*/i;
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

// 인지적 가드레일: 그녀가 말하지 않은 힘든 상태("rough day", "스트레스")를 단정하는 문장은 근거(최근 대화·기억)가 없으면 뺀다.
// 오디션 mem2: "perfect treat after a rough day", "stress with the move" — 그녀는 그런 말을 안 함
const ASSUMED = /rough day|long day|hard day|stress|exhausted|worn out|tired|힘든 하루|힘들었|스트레스|피곤했|피곤하|지쳤|지친 하루|疲れ|しんど|ストレス|大変だった|大変な一日/i;
const GROUNDS =
  /힘들|피곤|지쳐|지친|지쳤|스트레스|야근|속상|짜증|우울|바빴|아파|tired|exhaust|stress|rough|hard|long day|busy|overtime|upset|sick|疲れ|しんど|ストレス|大変|残業|忙し|つら|辛い/i;
const sentences = (t: string) => t.split(/(?<=[.!?。！？…~])\s+|\n+/).map((x) => x.trim()).filter(Boolean);

export function dropUngrounded(reply: string, evidence: string): string {
  if (GROUNDS.test(evidence)) return reply;
  const kept = sentences(reply).filter((x) => !ASSUMED.test(x));
  return kept.length ? kept.join('\n') : reply;
}

// 문자 단문 유지: 4문장 넘으면 앞 3문장 + 마지막 문장(보통 그녀에게 묻는 말). 오디션 mem2 m02 3문단 답장
export function capSentences(text: string, max = 4): string {
  const s = sentences(text);
  return s.length <= max ? text : [...s.slice(0, max - 1), s[s.length - 1]].join('\n');
}

// 남친 일정 핑계 차단: 사용자 결정 '언제든 바로 곁에' (실사용: "난 요즘 바빠서 운동은 못 했어"). 프롬프트 금지에도 나옴
const BUSY = /(난|나는|나도|내가|요즘)[^.!?\n]{0,12}(바빠|바빴|바쁘|일하느라|야근)|(나|난|나도|응)\s?(이제\s?|벌써\s?|먼저\s?)*(가야|가\s?봐야|들어가\s?봐야)|I('m| am|'ve been| was| have been) (so |really |pretty )?(busy|swamped|working late)|俺[^。！？\n]{0,10}(忙し|仕事で)/i;
export function dropBusyExcuses(reply: string): string {
  const kept = sentences(reply).filter((x) => !BUSY.test(x));
  return kept.length ? kept.join('\n') : reply;
}

// 지어낸 목격담 차단: 남친은 그녀 곁에서 본 적이 없다 (실사용: "네가 얼마나 치밀하게 준비했는지 내가 다 지켜봤어")
const INVENTED = /(내가|난|나는)\s?(다\s?|옆에서\s?|계속\s?)*(지켜봤|지켜보고 있었|봐\s?왔)|I('ve| have)? (been )?watch(ed|ing) you|ずっと見てた|見てきた/i;
export function dropInvented(reply: string): string {
  const kept = sentences(reply).filter((x) => !INVENTED.test(x));
  return kept.length ? kept.join('\n') : reply;
}

// 힘든 얘기 중 묻지 않은 조언·해결책 차단 (F: 해결보다 감정). 그녀가 방법을 물었으면 그대로
// 실사용(진단 5차): 주식 손실 자책에 "지금 당장 기분 전환할 수 있는 거 없을까?" → "이건 좀 어색하지않나"
const ADVICE = /(하는|하면|해\s?보는)\s?(게|것도|건)\s?(좋|어때|도움)|도움이\s?(될|돼)|추천|기분\s?전환|머리\s?식히|방법(은|이|을)|you should|try to|it might help|how about (trying|doing)|した方がいい|してみたら|おすすめ|気分転換/i;
const ASK_HELP = /어떻게\s?(해야|하지|할까)|뭐가\s?(좋을까|있을까)|추천|방법|조언|what should i|any (tips|advice)|how do i|どうしたら|アドバイス|おすすめ/i;
export function dropAdvice(reply: string, userText: string): string {
  if (ASK_HELP.test(userText)) return reply;
  const kept = sentences(reply).filter((x) => !ADVICE.test(x));
  return kept.length ? kept.join('\n') : reply;
}

export const sentenceList = (t: string) => sentences(t);

// 상투적인 위로 반복 차단: 최근 남친 말풍선에 이미 쓴 상투 표현이 또 나오면 그 문장을 뺌
// (진단 8차: 출근·야근·나른함에 "푹 쉬어"·"무리하지 마" 6번, 자책 안 했는데 "자책하지 않아도 돼")
const STOCK = /푹\s?쉬|무리하지|힘내|[화파]이팅|얼른 나아|자책하지|당연한 것 같아|당연해|소중하게|take it easy|get some rest|don'?t push yourself|ゆっくり休|無理しないで/gi;
// 최근 12말풍선 (진단 1008-1222: 힘내·화이팅 4번 → "화이팅 3번 했다"), 화이팅=파이팅
const stockKey = (x: string) => x.replace(/\s/g, '').toLowerCase().replace('파이팅', '화이팅');
const usedStock = (recentBf: string[]) => new Set((recentBf.slice(-12).join(' ').match(STOCK) ?? []).map(stockKey));
const repeatsStock = (s: string, used: Set<string>) => (s.match(STOCK) ?? []).some((p) => used.has(stockKey(p)));
export function dropStockRepeats(reply: string, recentBf: string[]): string {
  const used = usedStock(recentBf);
  if (!used.size) return reply;
  const kept = sentences(reply).filter((x) => !repeatsStock(x, used));
  return kept.some((x) => /[\p{L}\p{N}]/u.test(x)) ? kept.join('\n') : reply;
}

// 질문 금지 턴(들어 주기·마무리·답이 짧아짐)인데 모델이 또 물으면 코드로 뺌 — 지침만으로는 안 지켜짐 (진단 7차: listen인데 "혹시 오늘 뭐 먹고 싶었던 거 있어?")
const QEND = /[?？][\s\p{Extended_Pictographic}‍️ㅎㅋ~]*$/u;
export function dropQuestions(reply: string): string {
  const kept: string[] = [];
  let dropped = false;
  for (const x of sentences(reply)) {
    if (QEND.test(x) || (dropped && !/[\p{L}\p{N}]/u.test(x))) dropped = true; // 질문 + 그 뒤에 붙은 이모지만 있는 줄
    else {
      kept.push(x);
      dropped = false;
    }
  }
  return kept.some((x) => /[\p{L}\p{N}]/u.test(x)) ? kept.join('\n') : reply;
}

// 캐묻는 질문 반복 방지: 최근 남친 말풍선에 이미 "어떤 상황에서 / 언제 제일 …?"류가 있었으면 이번 답장 끝의 같은 질문은 뺀다
// 실사용(진단 5차): "어떤 순간에 제일 강하게 들었어?" → "어떤 부분에서 제일 크게…?" → "어떤 상황에서 그런 생각이 제일 많이 들었어?"
// 진단 6차: "제일 좋아하는 ~ 있어?", "제일 인상 깊었던 ~?", "특별히 신경 쓰이는 ~?"처럼 최상급 질문이 매 턴 반복 → 최상급 전반
const PROBE = /(어떤|무슨)\s?(상황|순간|부분|때|점|계기)|언제\s?(제일|가장)|제일|가장|특별히|what (moment|part|situation)|when did .* most|\bthe most\b|\bfavou?rite\b|in particular|どんな(時|とき|瞬間|ところ|状況)|一番|特に/i;
const isProbe = (s: string) => PROBE.test(s) && /[?？][\s\p{Extended_Pictographic}‍️ㅎㅋ~]*$/u.test(s);
export function dropRepeatProbe(reply: string, recentBf: string[]): string {
  const s = sentences(reply);
  let k = s.length - 1;
  while (k > 0 && !/[\p{L}\p{N}]/u.test(s[k])) k--; // 끝의 이모지만 있는 줄은 건너뛰고 마지막 문장
  if (k < 1 || !isProbe(s[k]) || !recentBf.slice(-6).flatMap(sentences).some(isProbe)) return reply;
  return [...s.slice(0, k), ...s.slice(k + 1)].join('\n');
}

// 같은 말 반복 방지: 최근 남친 말풍선과 똑같은 문장은 뺀다 (실사용: 같은 3줄 답장 3연속)
const normSentence = (t: string) => t.replace(/[\s.!?~…。！？、,ㅎㅋ]+/g, '').toLowerCase();
export function dropRepeats(reply: string, recentBf: string[]): string {
  const seen = new Set(recentBf.flatMap(sentences).map(normSentence).filter((x) => x.length >= 4));
  const kept = sentences(reply).filter((x) => !seen.has(normSentence(x)));
  return kept.length ? kept.join('\n') : reply;
}

// ---------- 첫 문장 먼저 보내기 (스트리밍) ----------
// 생성 중 첫 문장이 완성되면 바로 말풍선으로 → 첫 말풍선 2~3초 단축. 문장 단위 가드레일을 통과할 때만.
export function firstSentence(partial: string): string | null {
  if (partial.trimStart().startsWith('<')) return null; // 생각 채널 등 — 전체를 기다림
  const t = stripOpener(limitEmoji(partial.replace(/\*\*/g, ''), 1));
  const m = t.match(/^\s*([^\n]+?[.!?~…。！？]+)(?=\s|$)|^\s*([^\n]+)\n/);
  const s = (m?.[1] ?? m?.[2] ?? '').trim();
  return [...s].length >= 6 ? s : null;
}

export function sentenceOk(s: string, evidence: string, recentBf: string[], lang: Lang = 'ko'): boolean {
  if (BUSY.test(s) || INVENTED.test(s) || looksGarbled(s, lang) || offPersona(s)) return false;
  if (repeatsStock(s, usedStock(recentBf))) return false; // 먼저 보내는 첫 문장도 (그 경로는 dropStockRepeats를 안 거침)
  if (ASSUMED.test(s) && !GROUNDS.test(evidence)) return false;
  const n = normSentence(s);
  return !recentBf.flatMap(sentences).some((x) => normSentence(x) === n);
}

// 이미 보낸 첫 문장을 최종 답장에서 빼고 나머지만
export function withoutLead(text: string, lead: string): string {
  const s = sentences(text);
  if (s.length && normSentence(s[0]) === normSentence(lead)) return s.slice(1).join('\n');
  const t = text.trim();
  return t.startsWith(lead) ? t.slice(lead.length).trim() : t;
}

// 엔진 답장 → 앱에 표시할 최종 답장. evidence = 그녀가 실제로 한 말·기억 (추측 검사 근거)
export function finalizeReply(userText: string, reply: string, lang: Lang, evidence = userText): string {
  // 판단 줄(PLAN) 규칙이 system에 있어 선톡(일정 안부·기념일·열린 고리)에도 첫 줄로 나올 수 있음 → 그녀에게 보이지 않게 (답장 턴은 runTurn이 먼저 떼어 냄)
  reply = reply.replace(/^\s*PLAN:[^\n]*(\n|$)/i, '');
  const crisis = detectCrisis(userText);
  // 이모지 상한 2 (오디션: Gemma 과다 → 상한 필요, 진단 5차: 1개 제한+프롬프트 0~1이라 43말풍선 0개로 메마름). 위기엔 없음
  const base = fixTextingWords(stripOpener(limitEmoji(reply, crisis ? 0 : 2)), lang);
  const out = crisis ? base : capSentences(dropInvented(dropBusyExcuses(dropUngrounded(base, evidence)))); // 위기 답장은 자르지 않음
  // 모델이 이미 상담 번호를 말했으면 고정 문구를 덧붙이지 않음 (같은 안내 반복 방지)
  const hasHotline = /109|988|0120-?061-?338/.test(out);
  return crisis && !hasHotline ? `${out}\n${crisisLine[lang]}` : out;
}

// Gemma 4가 생각 채널(<|channel>thought …)을 내보내는 경우 정리. 생각이 끝나지 않고 잘렸으면 빈 문자열 → 호출부가 다시 시도
export function cleanModelText(text: string): string {
  let t = text.replace(/<think>[\s\S]*?<\/think>/g, '');
  if (t.includes('<|channel>')) {
    const end = t.lastIndexOf('<channel|>');
    t = end >= 0 ? t.slice(end + '<channel|>'.length) : '';
  }
  return t.replace(/<\|?[a-z_]+\|?>/g, '').replace(/\*\*/g, '').trim(); // 문자 대화에 마크다운 굵게 없음
}

// 입력 정화 (automaton injection-defense 참고): 그녀 말·기억·캘린더 글에 채팅 템플릿 특수 토큰(<start_of_turn>·<|turn>·<eos> 등)이
// 섞이면 토크나이저가 진짜 턴 경계로 읽어 대화 형식이 깨짐 → 프롬프트에 넣기 전에 제거. ZWJ는 이모지 조합에 쓰여 남김
const SPECIAL = /<\|[^<>\n]{0,40}>|<[^<>\n]{0,40}\|>|<\/?(start_of_turn|end_of_turn|start_of_image|end_of_image|bos|eos|pad|unk|mask)>/gi;
export const stripSpecial = (text: string) => text.replace(SPECIAL, '').replace(/[​﻿\0]/g, '');

// 비서 모드 감지:페르소나를 잃고 프롬프트를 '분석'하는 출력. 남친 말투엔 나올 일 없는 표지만 (오탐 = 재계산 비용)
// 실기기 진단 4차: 깨진 KV 캐시 → "제가 이해한 바는, 사용자가…", "[이어가기] 그녀가 방금 한 말의…"(지침 누출)
const ASSISTANT = /사용자|ユーザー|\bthe user\b|\bas an AI\b|language model|언어 ?모델|^\s*\[[^\]\n]{1,12}\]/im;
export const offPersona = (text: string) => ASSISTANT.test(text);

// 깨진 출력 감지: GPU(OpenCL)에서 지원 안 되는 형식(Q4_K_M)을 돌렸을 때 태국어·벵골어·아랍어 등이 뒤섞인 글자 (실기기 2026-10-05)
const OK_SCRIPT = /[\p{Script=Hangul}\p{Script=Latin}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
export function looksGarbled(text: string, lang: Lang): boolean {
  const letters = [...text].filter((c) => /\p{L}/u.test(c));
  if (letters.length < 4) return false;
  const ratio = (re: RegExp) => letters.filter((c) => re.test(c)).length / letters.length;
  if (letters.filter((c) => !OK_SCRIPT.test(c)).length / letters.length > 0.05) return true; // 우리 3개 언어에 없는 문자
  // 한글만으로 된 무너진 출력 (진단 1006-1725: "혹할살살세살살살기로상니자물으고지다녀…", "아니ᄒ으서라") —
  // 조합용 자모(키보드로 칠 수 없음) 또는 띄어쓰기 없는 24음절+ 덩어리
  if (/[ᄀ-ᇿ]/.test(text) || /[가-힣]{24,}/.test(text)) return true;
  if (lang === 'ko') return ratio(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u) > 0.3;
  if (lang === 'ja') return ratio(/\p{Script=Hangul}/u) > 0.2;
  return ratio(/[\p{Script=Hangul}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u) > 0.2;
}
