// 로컬 저장(대화·설정, kv.ts JSON 파일). TODO: expo-secure-store 키 + AES 암호화(op-sqlite/SQLCipher)로 교체.
import * as AsyncStorage from './kv';
import type { Msg } from './logic';
import { DEFAULT_TYPE, type MbtiType } from './persona';
import type { Lang } from './i18n';
import type { Favorite } from './favorites';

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

// 사용자 설정

export interface Settings {
  type: MbtiType;
  lang: Lang | 'auto';
  bfName: string; // 빈 값 → 언어별 기본 이름
}
const SKEY = 'fbf.settings.v1';
export const defaultSettings: Settings = { type: DEFAULT_TYPE, lang: 'auto', bfName: '' };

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
