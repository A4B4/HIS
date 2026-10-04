// 관계 성장: 대화를 시작한 날부터 날짜를 세고 기념일에 먼저 축하. 한국식 셈(시작일 = 1일째).
// 100·200·300·500·1000일 + 매년 같은 날(N주년).
import type { Lang } from './i18n';
import { dayKey } from './mood';
import prompts from './prompts.json';

const DAY = 86_400_000;
type DayKey = keyof typeof prompts.milestone_labels.ko;
export type Milestone = { days: number } | { years: number };

export function daysTogether(since: number, now: number): number {
  const a = new Date(`${dayKey(since)}T12:00:00`).getTime();
  const b = new Date(`${dayKey(now)}T12:00:00`).getTime();
  return Math.round((b - a) / DAY) + 1;
}

export function milestoneToday(since: number, now: number): Milestone | null {
  const n = daysTogether(since, now);
  if (String(n) in prompts.milestone_labels.ko) return { days: n };
  const s = new Date(since);
  const d = new Date(now);
  const years = d.getFullYear() - s.getFullYear();
  if (years >= 1 && d.getMonth() === s.getMonth() && d.getDate() === s.getDate()) return { years };
  return null;
}

export function milestoneNote(m: Milestone, lang: Lang): string {
  const label = 'days' in m ? prompts.milestone_labels[lang][String(m.days) as DayKey] : prompts.milestone_year[lang].replace('{n}', String(m.years));
  return prompts.milestone_note[lang].replace('{label}', label);
}

export const milestoneId = (m: Milestone) => ('days' in m ? `d${m.days}` : `y${m.years}`);
