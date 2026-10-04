// 초경량 키-값 저장: 앱 문서 폴더의 JSON 파일 (AsyncStorage 네이티브 모듈 대체). 웹은 localStorage(목업용, 암호화 안 함).
// 네이티브: 모든 값을 AES-256-GCM으로 암호화(seal.ts). 키(256비트)는 expo-secure-store = Android Keystore로 보호, 기기 밖으로 안 나감.
import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { open, seal, toB64, fromB64 } from './seal';

const dir = () => `${FileSystem.documentDirectory}kv/`;
const path = (key: string) => `${dir()}${key}.json`;
const web = Platform.OS === 'web';
const KEY_NAME = 'his.kv.key.v1';

let keyP: Promise<Uint8Array> | null = null;
function dataKey(): Promise<Uint8Array> {
  return (keyP ??= (async () => {
    const SecureStore = await import('expo-secure-store');
    const Crypto = await import('expo-crypto');
    const saved = await SecureStore.getItemAsync(KEY_NAME);
    if (saved) return fromB64(saved);
    const k = Crypto.getRandomBytes(32);
    await SecureStore.setItemAsync(KEY_NAME, toB64(k));
    return k;
  })().catch((e) => {
    keyP = null; // 다음에 다시 시도
    throw e;
  }));
}

export async function getItem(key: string): Promise<string | null> {
  if (web) return globalThis.localStorage?.getItem(key) ?? null;
  const p = path(key);
  if (!(await FileSystem.getInfoAsync(p)).exists) return null;
  const raw = await FileSystem.readAsStringAsync(p);
  try {
    return open(await dataKey(), raw);
  } catch (e) {
    // 키 손실·손상: 덮어써서 잃지 않도록 원본 보관 후 실패 처리
    await FileSystem.copyAsync({ from: p, to: `${dir()}${key}.${Date.now()}.bad` }).catch(() => {});
    throw e;
  }
}

export async function setItem(key: string, value: string): Promise<void> {
  if (web) return globalThis.localStorage?.setItem(key, value);
  const Crypto = await import('expo-crypto');
  const sealed = seal(await dataKey(), value, Crypto.getRandomBytes(12));
  await FileSystem.makeDirectoryAsync(dir(), { intermediates: true }).catch(() => {});
  await FileSystem.writeAsStringAsync(path(key), sealed);
}

export async function removeItem(key: string): Promise<void> {
  if (web) return globalThis.localStorage?.removeItem(key);
  await FileSystem.deleteAsync(path(key), { idempotent: true });
}
