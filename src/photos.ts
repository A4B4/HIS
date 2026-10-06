// 그녀가 보내는 사진: 기기에서 고른 이미지를 앱 폴더(photos/)로 복사해 대화에 붙임. 서버 없음 — 사진은 폰 안에만
// 사진 선택은 이미 있는 문서 선택기(expo-document-picker, image/*) — 새 네이티브 패키지 없이
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';

const dir = () => `${FileSystem.documentDirectory}photos/`;

// 고른 사진을 앱 폴더로 복사하고 경로 반환 (취소면 null)
export async function pickPhoto(id: string): Promise<string | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: 'image/*', copyToCacheDirectory: true });
  const a = r.canceled ? null : r.assets?.[0];
  if (!a) return null;
  const info = await FileSystem.getInfoAsync(dir());
  if (!info.exists) await FileSystem.makeDirectoryAsync(dir(), { intermediates: true });
  const ext = (a.name.match(/\.(jpe?g|png|webp|heic)$/i)?.[1] ?? 'jpg').toLowerCase();
  const path = `${dir()}${id}.${ext}`;
  await FileSystem.copyAsync({ from: a.uri, to: path });
  return path;
}

// 대화 삭제 시 사진도 함께
export async function clearPhotos(): Promise<void> {
  await FileSystem.deleteAsync(dir(), { idempotent: true });
}
