// 타이핑 호흡 제어. LLM 생성 속도와 무관하게 "실제 연인이 카톡하는" 리듬을 만든다.
// 가벼운 톡 → 짧게 생각하고 빠르게 연타 / 무거운 고민 → 길게 고민한 뒤 천천히 묵직하게.
// 위기 신호는 너무 오래 기다리게 하지 않는다(무거운 대화보다 짧은 생각 시간).
import { detectCrisis } from './guard';

export type Mood = 'crisis' | 'heavy' | 'excited' | 'light' | 'neutral';

interface Profile {
  read: [number, number]; // 읽음 표시까지(ms)
  think: [number, number]; // 첫 말풍선 타이핑 시작 전 고민 시간
  perChar: number; // 말풍선당 타이핑 시간 = 글자 수 × perChar
  bubble: [number, number]; // 말풍선 타이핑 시간 하한·상한
  gap: [number, number]; // 말풍선 사이 간격
}

export const PROFILES: Record<Mood, Profile> = {
  excited: { read: [200, 500], think: [200, 500], perChar: 28, bubble: [350, 1200], gap: [120, 300] },
  light: { read: [300, 900], think: [300, 700], perChar: 35, bubble: [400, 1500], gap: [200, 450] },
  neutral: { read: [500, 1500], think: [600, 1200], perChar: 50, bubble: [500, 2400], gap: [350, 700] },
  heavy: { read: [800, 2000], think: [2500, 4000], perChar: 70, bubble: [900, 3500], gap: [900, 1500] },
  crisis: { read: [300, 800], think: [1200, 2000], perChar: 60, bubble: [800, 3000], gap: [600, 900] },
};

// 간단한 키워드 분류 (ko/en/ja). LLM 호출 없이 즉시 판단.
// 몸 아픔 포함 (진단 7차: "배가 아프네" — '아파'만 있어 못 잡고 달리기 코스를 물음)
const HEAVY = /속상|서운|억울|우울|아프|아픈|아팠|몸살|감기|두통|열\s?나|체했|배탈|다래끼|stomach ?ache|headache|fever|feel sick|風邪|熱が|お腹|頭痛|마음이\s?(늘\s?|항상\s?)?(안\s?좋|불편|무거)|실망|자괴|후회|disappointed|regret|がっかり|後悔|외로|허전|힘들|지쳐|지친|울었|울고|눈물|짜증|화나|불안|무서|아파|상처|싸웠|헤어|혼났|혼나|뭐라 했|놓고 싶|의미를 모르|잠이 안|이상한 생각|떨려|망쳤|sad|upset|hurt|cry|cried|lonely|empty|anxious|scared|exhausted|depress|fight|broke up|scolded|give up|can'?t sleep|dark places|悲し|寂し|辛い|つらい|しんど|泣|不安|怖|疲れ|ケンカ|別れ|怒られ|投げ出|眠れない|痛い/i;
const EXCITED = /합격|붙었|대박|최고|신나|ㅋㅋㅋ|!!|yay|omg|passed|got the job|so happy|やった|最高|合格|嬉しい|！！/i;

export function classifyMood(userText: string): Mood {
  if (detectCrisis(userText)) return 'crisis';
  if (HEAVY.test(userText)) return 'heavy';
  if (EXCITED.test(userText)) return 'excited';
  const len = userText.trim().length;
  return len <= 15 ? 'light' : 'neutral';
}

export interface Plan {
  mood: Mood;
  read: number; // 사용자 메시지 → 읽음 표시
  think: number; // 읽음 → 첫 타이핑 시작 (생성 시간만큼 차감해서 사용)
  typing: number[]; // 말풍선별 타이핑 표시 시간
  gaps: number[]; // 말풍선 i 전송 후 다음 타이핑까지 (마지막은 0)
}

const between = ([a, b]: [number, number], rand: () => number) => Math.round(a + (b - a) * rand());
const clamp = (v: number, [a, b]: [number, number]) => Math.min(b, Math.max(a, v));

// intensity(0~1)를 주면 고민 시간을 강도에 맞춤: 무거울수록 더 오래 고민, 신날수록 더 빨리 반응.
export function planPacing(userText: string, bubbles: string[], rand: () => number = Math.random, intensity?: number): Plan {
  const mood = classifyMood(userText);
  const p = PROFILES[mood];
  const thinkPos = intensity == null ? rand() : mood === 'excited' ? 1 - intensity : intensity;
  const typing = bubbles.map((b) => clamp(Math.round(b.length * p.perChar * (0.85 + 0.3 * rand())), p.bubble));
  const gaps = bubbles.map((_, i) => (i === bubbles.length - 1 ? 0 : between(p.gap, rand)));
  return { mood, read: between(p.read, rand), think: between(p.think, () => thinkPos), typing, gaps };
}

// 고민 시간 중 이미 LLM 생성에 쓴 시간은 빼서, 생성이 느려도 총 대기가 과하게 늘지 않게 한다.
export function remainingThink(plan: Plan, elapsedMs: number): number {
  return Math.max(0, plan.think - elapsedMs);
}
