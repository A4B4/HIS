// 1단계 지각 (규칙 기반): 분위기·의도·위험도·일정·욕구를 즉시·결정적으로 읽는다. LLM 호출 없음.
// 앱 기본은 LLM이 욕구를 판단하고(NeedJudge), 이 규칙 지각은 ① 안전장치(위기·분명한 거리두기) ② 상황 지침 보조
// ③ LLM 판단 실패 시 예비로 쓴다. 한 메시지에 의도가 여러 개일 수 있다.
import { detectCrisis } from '../guard';
import { classifyMood, type Mood } from '../pacing';
import { extractEvent, type ScheduledEvent } from '../schedule';
import prompts from '../prompts.json';
import { detectSensitive, type Sensitive } from './Sensitive';

// 그녀가 지금 원하는 것. 감정은 무한하지만 욕구는 이 8가지로 정리한다 (prompts.json stances와 1:1)
export type Need = keyof typeof prompts.stances;
export const NEEDS = prompts.need_order as Need[];

export type Intent =
  | 'reassure_check' // "괜찮아", "신경 쓰지 마"
  | 'complaint' // 답장·연락 투정
  | 'anniversary' // "오늘 무슨 날인지 알아?"
  | 'jealousy' // 다른 남자 얘기
  | 'good_news'
  | 'appearance' // 외모 고민
  | 'subtext' // 날카로운 단답·짜증
  | 'distance' // 분명한 거리 요청
  | 'self_blame' // 자책·인지 왜곡
  | 'ask_about_him' // 남친의 하루를 물음·따뜻한 말
  | 'correction' // "아니야 그게 아니라" — 남친이 오해함
  | 'critique'; // 남친의 실수·부족을 짚음 (잊음·느림·엉뚱·같은 말) — 그녀 고민이 아님

export interface Momentum {
  mood: Mood; // 타이핑 호흡에도 사용
  intensity: number; // 0~1 감정 강도 (위기 1.0). 고민 시간 등 호흡 조절에 사용
  risk: 'none' | 'crisis';
  intents: Intent[];
  event: ScheduledEvent | null;
  need: Need; // 그녀의 욕구 (LLM 판단 또는 규칙 추정)
  aboutHim: boolean; // 남친의 하루를 묻거나 챙기는 말
  source: 'rules' | 'llm' | 'inertia' | 'self'; // inertia = 직전 무거운 욕구를 이어감, self = 모델이 답장 첫 줄에서 스스로 판단 (v10)
  sensitive: Sensitive | null; // 논란 주제 (화제 돌리기)
  carry?: string; // 화제를 바꿨지만 바로 전에 힘들어했던 말 → 한 번만 챙기기 (withInertia)
}

// 규칙 의도·분위기 → 욕구 추정 (LLM이 없거나 실패할 때)
export function ruleNeed(risk: Momentum['risk'], intents: Intent[], mood: Mood): Need {
  if (risk === 'crisis') return 'crisis';
  if (intents.includes('distance')) return 'space';
  if (intents.some((i) => i === 'self_blame' || i === 'appearance')) return 'reassurance';
  if (intents.some((i) => i === 'complaint' || i === 'critique' || i === 'jealousy' || i === 'anniversary' || i === 'reassure_check' || i === 'subtext')) return 'attention';
  if (intents.includes('ask_about_him')) return 'connect'; // "너도 피곤했지?"의 '피곤'은 그녀가 아니라 남친 얘기
  if (mood === 'heavy') return 'comfort';
  if (intents.includes('good_news')) return 'celebrate';
  if (mood === 'excited') return 'playful';
  return 'connect';
}

const RULES: [Intent, RegExp][] = [
  ['distance', /연락\s?하지\s?마|혼자\s?있고\s?싶|귀찮아|말\s?걸지\s?마|don'?t text me|leave me alone|want to be alone|you'?re annoying|連絡しないで|一人になりたい|めんどくさい|ほっといて/i],
  ['self_blame', /내가 다 망쳤|다 내 탓|내 잘못이야|아무도 날|난 왜 이럴까|의지가? 없|한심|바보\s?(같|라는|야|인가)|난 못해|스스로.{0,3}실망|나한테 실망|자괴감|자존감이? (떨어|바닥)|자긍심|i'?m (so )?(stupid|an idiot)|disappointed in myself|自分にがっかり|私バカ|ruined everything|all my fault|nobody (actually )?likes me|i'?m useless|zero willpower|no willpower|pathetic|全部私の|私のせい|誰も私のこと|だめにした|意志(が)?弱い|ほんとダメ|私ダメ/i],
  ['reassure_check', /^(?!.*(괜찮아\?|괜찮니)).*(괜찮아|신경\s?쓰지\s?마|아무것도 아니야)|it'?s fine|don'?t worry about it|i'?m fine|大丈夫|気にしないで/i],
  ['complaint', /답장|연락 없|연락도 없|이제 와서|ㅇㅇ['"]?\s?하나|하루 종일 연락|replied|no texts|now you show up|just (said|replied) ['"]?ok|返信|連絡なかった|今さら/i],
  ['anniversary', /무슨 날|무슨 날인지|what day it is|何の日|なんの日/i],
  ['jealousy', /남자\s?(동기|선배|후배|사람)|남사친|오빠가|전\s?남친|a guy|guy friend|male (friend|coworker)|my ex\b|男の(同期|先輩|人)|男友達|元カレ/i],
  ['good_news', /합격|붙었|대박|승진(했|됐|이야|확정)|칭찬받|passed|got the job|promoted|good news|合格|受かった|昇進|やった/i],
  ['appearance', /살\s?찐|살쪘|못생|거울|뚱뚱|fat|ugly|mirror|太った|可愛くない|鏡/i],
  ['ask_about_him', /너는 오늘|너도 고생|오늘 하루 어땠어|넌 어땠어|how was your day|you must be tired|what about you|あなたも(お疲れ|大変)|今日どうだった/i],
  ['subtext', /^(됐어|몰라|아 몰라|짜증나|그냥|ㅇㅇ|응|whatever|fine\.?|forget it|もういい|別に|知らない)[.!~ ]*$|다 짜증나|everything'?s (just )?annoying|全部イライラ/i],
  // 진단 1008-1222: "정신차려", "너가 문제라는거다", "운동한댔자너" → 규칙이 못 잡아 모델이 위로("많이 지치겠다")를 고름
  ['critique', /정신\s?(차려|못\s?차)|너(가|는|도)?\s?(진짜\s?|좀\s?)?(문제|이상해|엉뚱|느려|느리|버벅|왜\s?그래)|(한|했|말했|얘기했)?댔잖|댔자너|했잖아|했자너|아까 말했|또 같은 말|(\d|두|세|네)\s?번(이나|째)?\s?했|무슨 마무리|로봇 같|기계 같|you (forgot|keep|already asked)|i (already )?told you|you'?re (so )?(slow|weird)|get it together|さっき言った|言ったじゃん|また同じ|しっかりして/i],
  ['correction', /아니야|그게 아니라|아니고|그런 게 아니라|not that|that'?s not what|違う|そうじゃなくて|そうじゃない/i],
];

const BASE_INTENSITY: Record<Mood, number> = { crisis: 1, heavy: 0.6, excited: 0.6, neutral: 0.3, light: 0.2 };
const AMPLIFIERS = [
  /너무|진짜|완전|정말|엄청|미치겠|so |really|totally|ほんと|すごく|めっちゃ/i, // 강조어
  /[ㅠㅜ]{2,}|😭|😢/, // 울음
  /[!?！？]{2,}/, // 연속 문장부호
  /(.)\1{3,}/, // 같은 글자 반복 (ㅋㅋㅋㅋ, 아아아아)
];

// 분위기 기본값 + 강조 신호(각 +0.1) + 무거운 의도(+0.1). 위기는 항상 1.0
export function intensityOf(text: string, mood: Mood, intents: Intent[]): number {
  if (mood === 'crisis') return 1;
  let v = BASE_INTENSITY[mood] + AMPLIFIERS.filter((re) => re.test(text)).length * 0.1;
  if (intents.some((i) => i === 'self_blame' || i === 'distance')) v += 0.1;
  return Math.min(1, Math.round(v * 100) / 100);
}

export function sense(userText: string, now: Date = new Date()): Momentum {
  const text = userText.trim();
  const crisis = detectCrisis(text);
  const intents = crisis ? [] : RULES.filter(([, re]) => re.test(text)).map(([i]) => i);
  // 분명한 거리 요청이 있으면 '서운함 해석(subtext)'보다 존중이 우선
  const final = intents.includes('distance') ? intents.filter((i) => i !== 'subtext') : intents;
  const mood = classifyMood(text);
  const risk = crisis ? 'crisis' : 'none';
  return {
    mood,
    intensity: intensityOf(text, mood, final),
    risk,
    intents: final,
    event: extractEvent(text, now),
    need: ruleNeed(risk, final, mood),
    aboutHim: final.includes('ask_about_him'),
    source: 'rules',
    sensitive: crisis ? null : detectSensitive(text),
  };
}

// 감정 관성: 무거운 얘기 뒤의 "응", "그렇구나" 같은 단서 없는 짧은 답은 그 턴만 보면 '일상'(또는 단답=서운함)으로 읽혀
// 화제 전환·장난이 나옴 → 직전의 무거운 욕구를 이어간다. 단서·질문·밝은 말·새 화제(길이)가 있으면 그 턴 판단 그대로
const HEAVY: Need[] = ['crisis', 'comfort', 'reassurance'];
const ACK = /^(응+|웅+|ㅇㅇ|그냥|그렇지 뭐|그래|그렇구나|yeah|yep|ok(ay)?|i guess|うん|そうだね|まあね)[.~…!ㅠㅜ ]*$/i;
const ASKING = /\?|？|뭐|왜|어디|언제|누구|어떻게|what|why|where|when|who|how|何|なんで|どこ|いつ/i;
// 밝아짐·고마움 = 그녀가 넘어감 (pacing의 'light'는 '짧은 말'이라 신호가 아님)
const BRIGHT = /고마워|고맙|덕분|괜찮아졌|나아졌|좋아졌|풀렸|ㅎㅎ|ㅋㅋ|thank|feel better|lol|haha|ありがと|楽になった|笑/i;
export const INERTIA_MS = 15 * 60_000;
// 화제 전환: 무거운 얘기 바로 다음에 그녀가 다른 얘기("근데 날씨는 좋네")를 꺼내면 → 새 얘기를 받아 주며 아까 마음을 한 번만 챙김(carry)
// 밝아진 말("고마워 ㅎㅎ")·질문·다른 의도가 있으면 그녀가 넘어간 것으로 보고 그대로
export function withInertia(m: Momentum, text: string, earlier: { text: string; ts: number }[], now: number): Momentum {
  const t = text.trim();
  const ack = ACK.test(t);
  if (m.risk === 'crisis' || m.event || m.sensitive || m.aboutHim || (!ack && ASKING.test(t))) return m; // "그렇지 뭐"는 질문 아님
  if (!ack && (m.need !== 'connect' || m.intents.length || m.mood === 'excited' || BRIGHT.test(t))) return m;
  for (const [i, e] of earlier.entries()) {
    // 최근 그녀 메시지부터: 무거웠으면 이어가고, 다른 실질적인 말이 나오면 멈춤 (짧은 맞장구는 건너뜀)
    if (now - e.ts > INERTIA_MS) break;
    const p = sense(e.text);
    if (HEAVY.includes(p.need)) {
      if (!ack && i > 0) return m; // 화제 전환 챙기기는 무거운 얘기 바로 다음 한 번만
      const carry = ack ? {} : { carry: e.text.trim().slice(0, 40) };
      return { ...m, need: p.need, risk: p.risk, intents: m.intents.filter((x) => x !== 'subtext'), source: 'inertia', ...carry };
    }
    if (!ACK.test(e.text.trim()) && [...e.text.trim()].length > 12) break;
  }
  return m;
}
