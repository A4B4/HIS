// 백업 파일 저장·공유·복원. 공유 화면에서 'Drive에 저장' 등을 고르면 업로드는 그 앱이 함 → 이 앱엔 네트워크·계정 코드 없음.
import * as FileSystem from 'expo-file-system/legacy';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import * as Crypto from 'expo-crypto';
import * as kv from './kv';
import { BACKUP_KEYS, backupFileName, packBackup, unpackBackup } from './backup';

export async function exportBackup(pass: string): Promise<void> {
  const items: Record<string, string> = {};
  for (const k of BACKUP_KEYS) {
    const v = await kv.getItem(k);
    if (v != null) items[k] = v;
  }
  const text = await packBackup(items, pass, Crypto.getRandomBytes(16), Crypto.getRandomBytes(12));
  const path = `${FileSystem.cacheDirectory}${backupFileName()}`;
  await FileSystem.writeAsStringAsync(path, text);
  try {
    await Sharing.shareAsync(path, { mimeType: 'application/octet-stream', dialogTitle: 'HIS backup' });
  } finally {
    await FileSystem.deleteAsync(path, { idempotent: true }); // 공유가 끝나면 임시 파일 삭제
  }
}

// 파일 선택 → 비밀번호로 풀기 → 현재 데이터 덮어쓰기. 취소하면 false
export async function importBackup(pass: string): Promise<boolean> {
  const r = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (r.canceled || !r.assets?.[0]) return false;
  const uri = r.assets[0].uri;
  try {
    const { items } = await unpackBackup(await FileSystem.readAsStringAsync(uri), pass);
    for (const k of BACKUP_KEYS) {
      if (k in items) await kv.setItem(k, items[k]);
      else await kv.removeItem(k);
    }
    return true;
  } finally {
    await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
  }
}
