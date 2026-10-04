// 감정 흐름: 턴마다 지각 결과(욕구·강도·위기)를 하루 단위로 기록 → 패턴을 판단 블록 한 줄로, 필요하면 먼저 안부.
// 대화창엔 절대 표시하지 않음. 규칙·통계, 기기 안 저장(storage.ts). 패턴이 있을 때만 토큰을 씀.
import type { Lang } from './i18n';
import type { Need } from './agent/MomentumSensor';
import prompts from './prompts.json';

export interface DayLog {
  date: string; // YYYY-MM-DD (기기 현지 시각)
  total: number; // 그녀의 턴 수
  heavy: number; // 무거운 욕구(위기·거리두기·위로·안심) 턴 수
  crisis: boolean;
  checkedIn?: boolean; // 이날 먼저 안부를 보냄
}

const HEAVY: Need[] = ['crisis', 'space', 'comfort', 'reassurance'];
const KEEP_DAYS = 60;
const DAY = 86_400_000;

export const dayKey = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const isHeavy = (d: DayLog) => d.crisis || (d.total >= 2 && d.heavy / d.total >= 0.5);

export function logTurn(logs: DayLog[], t: { need: Need; risk: 'none' | 'crisis' }, now: number): DayLog[] {
  const key = dayKey(now);
  const out = logs.filter((d) => now - new Date(`${d.date}T12:00:00`).getTime() < KEEP_DAYS * DAY).map((d) => ({ ...d }));
  let day = out.find((d) => d.date === key);
  if (!day) out.push((day = { date: key, total: 0, heavy: 0, crisis: false }));
  day.total++;
  if (HEAVY.includes(t.need) || t.risk === 'crisis') day.heavy++;
  if (t.risk === 'crisis') day.crisis = true;
  return out;
}

export type Pattern = { kind: 'recent_crisis' | 'heavy_streak' | 'brightening' } | { kind: 'weekday'; day: number };

// 오늘 이전 기록 + 오늘 지금까지로 판단. 우선순위: 위기 > 연속 힘듦 > 밝아짐 > 요일 패턴
export function moodPattern(logs: DayLog[], now: number): Pattern | null {
  const by = new Map(logs.map((d) => [d.date, d]));
  const back = (n: number) => by.get(dayKey(now - n * DAY));
  for (let n = 1; n <= 3; n++) if (back(n)?.crisis) return { kind: 'recent_crisis' };
  let streak = 0;
  for (let n = 1; n <= 7; n++) {
    const d = back(n);
    if (d && isHeavy(d)) streak++;
    else if (d) break;
  }
  const today = back(0);
  if (streak >= 3) return today && today.total >= 2 && !isHeavy(today) ? { kind: 'brightening' } : { kind: 'heavy_streak' };
  const wd = new Date(now).getDay();
  const sameDay = [7, 14, 21, 28].map((n) => back(n)).filter((d): d is DayLog => !!d);
  if (sameDay.filter(isHeavy).length >= 3) return { kind: 'weekday', day: wd };
  return null;
}

export function moodNote(p: Pattern | null, lang: Lang): string {
  if (!p) return '';
  const text = prompts.mood_notes[p.kind][lang].replace('{day}', p.kind === 'weekday' ? prompts.weekdays[lang][p.day] : '');
  return `${prompts.mood_label[lang]} ${text}`;
}

// 먼저 안부: 최근 위기 또는 이틀 이상 연속 힘듦, 오늘 아직 안 물었을 때
export function needsCheckin(logs: DayLog[], now: number): boolean {
  const by = new Map(logs.map((d) => [d.date, d]));
  const back = (n: number) => by.get(dayKey(now - n * DAY));
  if (back(0)?.checkedIn) return false;
  if ([1, 2, 3].some((n) => back(n)?.crisis)) return true;
  return [1, 2].every((n) => {
    const d = back(n);
    return !!d && isHeavy(d);
  });
}

export function markCheckedIn(logs: DayLog[], now: number): DayLog[] {
  const key = dayKey(now);
  const out = logs.map((d) => ({ ...d }));
  const day = out.find((d) => d.date === key);
  if (day) day.checkedIn = true;
  else out.push({ date: key, total: 0, heavy: 0, crisis: false, checkedIn: true });
  return out;
}

export const checkinNote = (lang: Lang) => prompts.mood_checkin[lang];
