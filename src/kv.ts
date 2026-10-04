// 초경량 키-값 저장: 앱 문서 폴더의 JSON 파일 (AsyncStorage 네이티브 모듈 대체). 웹은 localStorage.
import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';

const dir = () => `${FileSystem.documentDirectory}kv/`;
const path = (key: string) => `${dir()}${key}.json`;
const web = Platform.OS === 'web';

export async function getItem(key: string): Promise<string | null> {
  if (web) return globalThis.localStorage?.getItem(key) ?? null;
  const p = path(key);
  return (await FileSystem.getInfoAsync(p)).exists ? FileSystem.readAsStringAsync(p) : null;
}

export async function setItem(key: string, value: string): Promise<void> {
  if (web) return globalThis.localStorage?.setItem(key, value);
  await FileSystem.makeDirectoryAsync(dir(), { intermediates: true }).catch(() => {});
  await FileSystem.writeAsStringAsync(path(key), value);
}

export async function removeItem(key: string): Promise<void> {
  if (web) return globalThis.localStorage?.removeItem(key);
  await FileSystem.deleteAsync(path(key), { idempotent: true });
}
