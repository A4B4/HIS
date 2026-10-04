// 1단계 지각: 사용자 메시지에서 분위기·의도·위험도·일정을 읽는다. 순수 함수, LLM 호출 없음(즉시·결정적).
// 한 메시지에 의도가 여러 개일 수 있다 (예: "괜찮아... 근데 하루 종일 연락 없더라" → reassure_check + complaint).
import { detectCrisis } from '../guard';
import { classifyMood, type Mood } from '../pacing';
import { extractEvent, type ScheduledEvent } from '../schedule';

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
  | 'ask_about_him'; // 남친의 하루를 물음·따뜻한 말

export interface Momentum {
  mood: Mood; // 타이핑 호흡에도 사용
  intensity: number; // 0~1 감정 강도 (위기 1.0). 고민 시간 등 호흡 조절에 사용
  risk: 'none' | 'crisis';
  intents: Intent[];
  event: ScheduledEvent | null;
}

const RULES: [Intent, RegExp][] = [
  ['distance', /연락\s?하지\s?마|혼자\s?있고\s?싶|귀찮아|말\s?걸지\s?마|don'?t text me|leave me alone|want to be alone|you'?re annoying|連絡しないで|一人になりたい|めんどくさい|ほっといて/i],
  ['self_blame', /내가 다 망쳤|다 내 탓|내 잘못이야|아무도 날|난 왜 이럴까|ruined everything|all my fault|nobody (actually )?likes me|i'?m useless|全部私の|私のせい|誰も私のこと|だめにした/i],
  ['reassure_check', /^(?!.*(괜찮아\?|괜찮니)).*(괜찮아|신경\s?쓰지\s?마|아무것도 아니야)|it'?s fine|don'?t worry about it|i'?m fine|大丈夫|気にしないで/i],
  ['complaint', /답장|연락 없|연락도 없|이제 와서|ㅇㅇ['"]?\s?하나|하루 종일 연락|replied|no texts|now you show up|just (said|replied) ['"]?ok|返信|連絡なかった|今さら/i],
  ['anniversary', /무슨 날|무슨 날인지|what day it is|何の日/i],
  ['jealousy', /남자\s?(동기|선배|후배|사람|친구)|남사친|오빠가|전\s?남친|a guy|guy friend|male (friend|coworker)|my ex\b|男の(同期|先輩|人)|男友達|元カレ/i],
  ['good_news', /합격|붙었|대박|승진|칭찬받|passed|got the job|promoted|good news|合格|受かった|昇進|やった/i],
  ['appearance', /살\s?찐|살쪘|못생|거울|뚱뚱|fat|ugly|mirror|太った|可愛くない|鏡/i],
  ['ask_about_him', /너는 오늘|너도 고생|오늘 하루 어땠어|넌 어땠어|how was your day|you must be tired|what about you|あなたも(お疲れ|大変)|今日どうだった/i],
  ['subtext', /^(됐어|몰라|아 몰라|짜증나|그냥|ㅇㅇ|응|whatever|fine\.?|forget it|もういい|別に|知らない)[.!~ ]*$|다 짜증나|everything'?s (just )?annoying|全部イライラ/i],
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
  return { mood, intensity: intensityOf(text, mood, final), risk: crisis ? 'crisis' : 'none', intents: final, event: extractEvent(text, now) };
}
