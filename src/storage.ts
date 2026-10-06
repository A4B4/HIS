// 로컬 저장(대화·설정·♡·감정·관계). kv.ts가 AES-256-GCM으로 암호화해 기기 안 파일에 저장.
import * as AsyncStorage from './kv';
import type { Msg } from './logic';
import { DEFAULT_TYPE, type MbtiType } from './persona';
import type { Lang } from './i18n';
import type { Favorite } from './favorites';
import type { DayLog } from './mood';
import type { Lessons } from './lessons';
import type { CalNote } from './calendar';

const KEY = 'fbf.chat.v1';

export async function loadMsgs(): Promise<Msg[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Msg[]) : [];
  } catch {
    return [];
  }
}

export async function saveMsgs(list: Msg[]): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(list.slice(-500)));
  } catch {}
}

// ♡ 표시한 답장 (개인 예시 대화)
const FKEY = 'fbf.favorites.v1';
export async function loadFavorites(): Promise<Favorite[]> {
  try {
    const raw = await AsyncStorage.getItem(FKEY);
    return raw ? (JSON.parse(raw) as Favorite[]) : [];
  } catch {
    return [];
  }
}
export async function saveFavorites(list: Favorite[]): Promise<void> {
  try {
    await AsyncStorage.setItem(FKEY, JSON.stringify(list));
  } catch {}
}

// 감정 흐름 (하루 단위 기록, mood.ts)
const MKEY = 'fbf.mood.v1';
export async function loadMood(): Promise<DayLog[]> {
  try {
    const raw = await AsyncStorage.getItem(MKEY);
    return raw ? (JSON.parse(raw) as DayLog[]) : [];
  } catch {
    return [];
  }
}
export async function saveMood(logs: DayLog[]): Promise<void> {
  try {
    await AsyncStorage.setItem(MKEY, JSON.stringify(logs));
  } catch {}
}

// 관계 (시작일, 축하한 기념일)
export interface Relationship {
  since: number | null;
  celebrated: string[]; // milestoneId
}
const RKEY = 'fbf.rel.v1';
export async function loadRelationship(): Promise<Relationship> {
  try {
    const raw = await AsyncStorage.getItem(RKEY);
    return raw ? { since: null, celebrated: [], ...JSON.parse(raw) } : { since: null, celebrated: [] };
  } catch {
    return { since: null, celebrated: [] };
  }
}
export async function saveRelationship(r: Relationship): Promise<void> {
  try {
    await AsyncStorage.setItem(RKEY, JSON.stringify(r));
  } catch {}
}

// 캘린더 — 그녀가 직접 넣은 일정·메모 (src/calendar.ts)
export const CKEY = 'fbf.cal.v1';
export async function loadCalendar(): Promise<CalNote[]> {
  try {
    const raw = await AsyncStorage.getItem(CKEY);
    return raw ? (JSON.parse(raw) as CalNote[]) : [];
  } catch {
    return [];
  }
}
export async function saveCalendar(notes: CalNote[]): Promise<void> {
  try {
    await AsyncStorage.setItem(CKEY, JSON.stringify(notes));
  } catch {}
}

// 자기 교정 기억 (그녀가 싫어한 것, src/lessons.ts)
export const LKEY = 'fbf.lessons.v1';
export async function loadLessons(): Promise<Lessons> {
  try {
    const raw = await AsyncStorage.getItem(LKEY);
    return raw ? (JSON.parse(raw) as Lessons) : {};
  } catch {
    return {};
  }
}
export async function saveLessons(l: Lessons): Promise<void> {
  try {
    await AsyncStorage.setItem(LKEY, JSON.stringify(l));
  } catch {}
}

// 사용자 설정

export interface Settings {
  type: MbtiType;
  lang: Lang | 'auto';
  bfName: string; // 빈 값 → 언어별 기본 이름
  notifPreview: boolean; // 앱을 안 볼 때 답장 알림에 내용 미리보기
  userName: string; // 남친이 그녀를 부르는 이름 (빈 값 → 이름 없이)
  askedName: boolean; // 대화에서 이름을 물어봤음 (한 번만)
}
const SKEY = 'fbf.settings.v1';
export const defaultSettings: Settings = { type: DEFAULT_TYPE, lang: 'auto', bfName: '', notifPreview: true, userName: '', askedName: false };

export async function loadSettings(): Promise<Settings> {
  try {
    const raw = await AsyncStorage.getItem(SKEY);
    return raw ? { ...defaultSettings, ...JSON.parse(raw) } : defaultSettings;
  } catch {
    return defaultSettings;
  }
}

export async function saveSettings(s: Settings): Promise<void> {
  try {
    await AsyncStorage.setItem(SKEY, JSON.stringify(s));
  } catch {}
}
