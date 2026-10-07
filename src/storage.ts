// 로컬 저장(대화·설정·♡·감정·관계·캘린더·자기 교정). kv.ts가 AES-256-GCM으로 암호화해 기기 안 파일에 저장.
// 읽기 실패(파일 없음·손상)는 기본값, 쓰기 실패는 무시 — 저장 문제로 대화가 멈추지 않게
import * as kv from './kv';
import type { Msg } from './logic';
import { DEFAULT_TYPE, type MbtiType } from './persona';
import type { Lang } from './i18n';
import type { Favorite } from './favorites';
import type { DayLog } from './mood';
import type { Lessons } from './lessons';
import type { CalNote } from './calendar';

// 키 하나 = JSON 값 하나. 객체 기본값은 저장된 값과 합침 (새 필드가 생겨도 옛 파일이 읽히게)
function slot<T>(key: string, fallback: () => T) {
  const load = async (): Promise<T> => {
    try {
      const raw = await kv.getItem(key);
      if (!raw) return fallback();
      const v = JSON.parse(raw);
      const base = fallback();
      return base && typeof base === 'object' && !Array.isArray(base) ? { ...base, ...v } : v;
    } catch {
      return fallback();
    }
  };
  const save = async (v: T): Promise<void> => {
    try {
      await kv.setItem(key, JSON.stringify(v));
    } catch {}
  };
  return [load, save] as const;
}

const chat = slot<Msg[]>('fbf.chat.v1', () => []);
export const loadMsgs = chat[0];
export const saveMsgs = (list: Msg[]) => chat[1](list.slice(-500));

// ♡ 표시한 답장 (개인 예시 대화)
export const [loadFavorites, saveFavorites] = slot<Favorite[]>('fbf.favorites.v1', () => []);

// 감정 흐름 (하루 단위 기록, mood.ts)
export const [loadMood, saveMood] = slot<DayLog[]>('fbf.mood.v1', () => []);

// 관계 (시작일, 축하한 기념일)
export interface Relationship {
  since: number | null;
  celebrated: string[]; // milestoneId
}
export const [loadRelationship, saveRelationship] = slot<Relationship>('fbf.rel.v1', () => ({ since: null, celebrated: [] }));

// 캘린더 — 그녀가 직접 넣은 일정·메모 (src/calendar.ts)
export const [loadCalendar, saveCalendar] = slot<CalNote[]>('fbf.cal.v1', () => []);

// 자기 교정 기억 (그녀가 싫어한 것, src/lessons.ts)
export const [loadLessons, saveLessons] = slot<Lessons>('fbf.lessons.v1', () => ({}));

// 사용자 설정
export interface Settings {
  type: MbtiType;
  lang: Lang | 'auto';
  bfName: string; // 빈 값 → 언어별 기본 이름
  notifPreview: boolean; // 앱을 안 볼 때 답장 알림에 내용 미리보기
  userName: string; // 남친이 그녀를 부르는 이름 (빈 값 → 이름 없이)
  askedName: boolean; // 대화에서 이름을 물어봤음 (한 번만)
}
export const defaultSettings: Settings = { type: DEFAULT_TYPE, lang: 'auto', bfName: '', notifPreview: true, userName: '', askedName: false };
export const [loadSettings, saveSettings] = slot<Settings>('fbf.settings.v1', () => defaultSettings);
