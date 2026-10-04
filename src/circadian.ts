// 남친의 가상 일과 (v4 '너의 하루'). 현재 시각·요일로 상태 문구를 고른다. 문구 원본은 prompts.json.
import type { Lang } from './i18n';
import prompts from './prompts.json';

export type Slot = keyof typeof prompts.circadian.slots;

export function slotFor(d: Date): Slot {
  const h = d.getHours();
  const weekend = d.getDay() === 0 || d.getDay() === 6;
  if (h >= 23 || h < 2) return 'late_night';
  if (h >= 20) return 'night';
  if (h < 6) return 'late_night';
  if (weekend) return 'weekend_day';
  if (h < 11) return 'weekday_morning';
  if (h < 14) return 'weekday_lunch';
  if (h < 18) return 'weekday_afternoon';
  return 'weekday_evening';
}

export function circadianBlock(lang: Lang, d: Date = new Date()): string {
  const { label, slots } = prompts.circadian;
  return `${label[lang]} ${slots[slotFor(d)][lang]}`;
}
