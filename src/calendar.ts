// 캘린더: 그녀에 대한 날짜별 기록 — 남친이 '매일을 기억하는' 화면이자, AI에게 주는 정확한 날짜 기억.
// 자동(대화에서 인식한 일정 · 그날 생긴 기억 · 그날 기분 · 기념일) + 직접(그녀가 넣은 일정·메모).
// 날짜가 박힌 사실은 여기서 확실하게 → AI는 매 턴 '오늘/내일 일정'만 짧게 받음 (기억 정리·검색에 덜 기댐)
import type { Lang } from './i18n';
import type { Memory } from './memory/logic';
import { dayKey, type DayLog } from './mood';
import { milestoneToday, type Milestone } from './relationship';
import type { Followup } from './proactive';

export interface CalNote {
  id: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:MM (일정이면)
  title: string;
  emoji: string; // 스티커 (📌💼🏥🎂✈️💪🍽️📝)
  followId?: string; // 안부 예약 (앞날 일정이면)
}

// 스티커 32종 (가로로 넘겨 고름): 약속·일 · 데이트·놀기 · 먹기 · 몸·마음 · 기념일 · 기타
export const STICKERS = [
  '📌', '💼', '📚', '✏️', '💻', '📞',
  '💕', '🎬', '☕', '🛍️', '🎤', '🎮', '🏖️', '✈️',
  '🍽️', '🍰', '🍻', '🍜',
  '💪', '🏃‍♀️', '🧘‍♀️', '🏥', '💊', '💇‍♀️', '💅', '😴',
  '🎂', '🎁', '🎉', '🌸', '🐶', '⭐',
];
export const TIME_CHIPS = [9, 12, 15, 19]; // 시간은 칩으로 톡 (아침·점심·오후·저녁) + 시간 없음

export interface CalData {
  notes: CalNote[];
  followups: Followup[];
  memories: Memory[];
  mood: DayLog[];
  since: number | null; // 관계 시작일 (기념일)
}

export interface DayInfo {
  date: string;
  notes: CalNote[]; // 그녀가 직접 넣은 것
  events: Followup[]; // 대화에서 자동 인식한 일정
  memories: Memory[]; // 그날 처음 기억한 것
  mood?: DayLog;
  milestone: Milestone | null;
}

// 월 달력 칸: 일요일 시작, 앞 빈칸은 null (6주 = 42칸)
export function monthGrid(year: number, month: number): (string | null)[] {
  const first = new Date(year, month, 1).getDay();
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (string | null)[] = Array.from({ length: first }, () => null);
  for (let d = 1; d <= days; d++) cells.push(dayKey(new Date(year, month, d).getTime()));
  while (cells.length % 7) cells.push(null);
  return cells;
}

const noon = (date: string) => new Date(`${date}T12:00:00`).getTime();

export function dayInfo(date: string, data: CalData): DayInfo {
  return {
    date,
    notes: data.notes.filter((n) => n.date === date).sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99')),
    events: data.followups.filter((f) => f.event.kind !== 'custom' && dayKey(f.event.start) === date).sort((a, b) => a.event.start - b.event.start),
    memories: data.memories.filter((m) => dayKey(m.ts) === date),
    mood: data.mood.find((d) => d.date === date),
    milestone: data.since != null ? milestoneToday(data.since, noon(date)) : null,
  };
}

const hhmm = (t: number) => {
  const d = new Date(t);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

// AI 판단 블록용: 오늘·내일 그녀의 일정 (최대 4개). 없으면 ''. 남친이 '알고 챙기게' — 전날 응원, 당일 안부
export function agendaLine(data: CalData, now: number, lang: Lang, kindName: (f: Followup) => string): string {
  const days = [dayKey(now), dayKey(now + 86_400_000)];
  const label = { ko: ['오늘', '내일'], en: ['today', 'tomorrow'], ja: ['今日', '明日'] }[lang];
  const items: string[] = [];
  days.forEach((date, i) => {
    const info = dayInfo(date, data);
    for (const n of info.notes) items.push(`${label[i]} ${n.time ? `${n.time} ` : ''}${n.emoji}${n.title}`);
    for (const f of info.events) if (!f.delivered) items.push(`${label[i]} ${f.event.timeKnown ? `${hhmm(f.event.start)} ` : ''}${kindName(f)}`);
  });
  if (!items.length) return '';
  const head = { ko: '[그녀의 일정 — 캘린더]', en: '[Her schedule — calendar]', ja: '[彼女の予定 — カレンダー]' }[lang];
  return `${head} ${items.slice(0, 4).join(' · ')}`;
}