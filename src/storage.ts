// 로컬 저장. TODO: expo-secure-store 키 + AES 암호화(op-sqlite/SQLCipher)로 교체.
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Msg } from './logic';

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
