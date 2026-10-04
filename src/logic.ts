// 말풍선 분할·연타 로직. 순수 함수 → 테스트 용이.
import { Platform } from 'react-native';

export type Sender = 'me' | 'bf';
export interface Msg {
  id: string;
  sender: Sender;
  text: string;
  ts: number;
  read?: boolean;
}

const MAX_BUBBLE = 40; // 한 말풍선 최대 글자 수(대략)

// 문장 경계(. ! ? … ~ 줄바꿈, CJK 구두점)로 자른 뒤 짧은 조각은 합침.
export function splitIntoBubbles(text: string): string[] {
  const parts = text
    .replace(/\r/g, '')
    .split(/(?<=[.!?…~。！？\n])\s*/u)
    .map((s) => s.trim())
    .filter(Boolean);
  const out: string[] = [];
  for (const p of parts) {
    const last = out[out.length - 1];
    if (last && last.length + p.length + 1 <= 14) out[out.length - 1] = `${last} ${p}`;
    else if (p.length > MAX_BUBBLE) out.push(...hardWrap(p));
    else out.push(p);
  }
  return out.length ? out : [text.trim()];
}

function hardWrap(s: string): string[] {
  const words = s.split(/(\s+|,\s*|、)/u);
  const out: string[] = [];
  let cur = '';
  for (const w of words) {
    if ((cur + w).trim().length > MAX_BUBBLE && cur.trim()) {
      out.push(cur.trim());
      cur = w;
    } else cur += w;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

// 연타 지연(ms): 글자 수 비례 타이핑 시간 + 랜덤 흔들림, 상·하한.
export function burstDelay(text: string, rand = Math.random): number {
  const base = 350 + text.length * 55;
  const jitter = (rand() - 0.5) * 300;
  return Math.min(2600, Math.max(450, base + jitter));
}

// 같은 발신자·같은 분(minute)이면 시간 표시는 마지막 말풍선에만.
export function showTime(list: Msg[], i: number): boolean {
  const a = list[i];
  const b = list[i + 1];
  if (!b) return true;
  return b.sender !== a.sender || minuteKey(b.ts) !== minuteKey(a.ts);
}

// 연속 말풍선 첫 개만 아바타/이름.
export function isFirstInGroup(list: Msg[], i: number): boolean {
  const p = list[i - 1];
  return !p || p.sender !== list[i].sender || minuteKey(p.ts) !== minuteKey(list[i].ts);
}

export function needsDateDivider(list: Msg[], i: number): boolean {
  const p = list[i - 1];
  return !p || dayKey(p.ts) !== dayKey(list[i].ts);
}

const minuteKey = (t: number) => Math.floor(t / 60000);
const dayKey = (t: number) => new Date(t).toDateString();

// 한글 단어 중간 줄바꿈 방지.
// web: CSS word-break: keep-all 사용(Bubble 스타일). iOS: lineBreakStrategyIOS="hangul-word".
// Android: keep-all 미지원 → 단어 내부 글자 사이에 WORD JOINER(U+2060) 삽입.
const WJ = '⁠';
export function keepAll(text: string): string {
  if (Platform.OS !== 'android') return text;
  return text.replace(/[가-힣ㄱ-ㆎ]{2,}/g, (w) => w.split('').join(WJ));
}

// 시간 인지 선톡: 현재 시각 → 상황 키.
export type TimeSlot = 'morning' | 'lunch' | 'evening' | 'night' | 'lateNight';
export function timeSlot(d = new Date()): TimeSlot {
  const h = d.getHours();
  if (h >= 6 && h < 11) return 'morning';
  if (h >= 11 && h < 14) return 'lunch';
  if (h >= 14 && h < 21) return 'evening';
  if (h >= 21 || h < 1) return 'night';
  return 'lateNight';
}
