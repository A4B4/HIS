// 온디바이스 모델 파일 관리: 존재 확인, 다운로드(이어받기), 기기 내 파일에서 가져오기, 삭제.
import * as FileSystem from 'expo-file-system/legacy';
import * as DocumentPicker from 'expo-document-picker';
import * as AsyncStorage from './kv';

export const MODEL = {
  name: 'Gemma-4-E4B-it Q4_K_M',
  file: 'gemma-4-E4B-it-Q4_K_M.gguf',
  // TODO: 배포용 다운로드 주소 확정 (자체 CDN 권장). 지금은 Hugging Face 경로를 가정.
  url: 'https://huggingface.co/unsloth/gemma-4-E4B-it-GGUF/resolve/main/gemma-4-E4B-it-Q4_K_M.gguf',
  minBytes: 4_000_000_000, // 이보다 작으면 손상/미완료로 판단 (실제 약 4.6GB)
};

const RESUME_KEY = 'fbf.model.resume.v1';
const FILE_KEY = 'fbf.model.file.v1'; // 가져온 원래 파일명 (형식 판별: Q4_0이면 GPU 가속 대상)

export async function modelFileName(): Promise<string> {
  return (await AsyncStorage.getItem(FILE_KEY).catch(() => null)) ?? MODEL.file;
}
// Adreno OpenCL이 가속하는 형식
export const gpuFriendly = (file: string) => /q4_0|q6_k/i.test(file);
const dir = () => `${FileSystem.documentDirectory}models/`;
export const modelPath = () => `${dir()}${MODEL.file}`;
// 고정 프롬프트 KV 캐시 (llm.ts). tag = 계산 설정 지문(백엔드·n_ctx·llama.rn 빌드) → 설정이 바뀌면 다른 파일이라 옛 캐시를 안 씀
// (토큰만 같으면 llama.rn은 캐시를 그대로 재사용 — 진단 4차: OpenCL+Q4_K_M에서 깨진 KV가 CPU 전환 뒤에도 재사용 → 페르소나 붕괴)
export const sessionPath = (tag: string) => `${dir()}kv-${tag}.session`;
// KV 캐시 파일 폐기 (keep 제외). 모델 교체·삭제·출력 망가짐 때 전부, 예열 때는 지금 설정 것만 남김. prompt·kv = 옛 이름
export async function dropSession(keep?: string) {
  const names = await FileSystem.readDirectoryAsync(dir()).catch(() => [] as string[]);
  const old = names.filter((n) => /^(kv.*|prompt)\.session$/.test(n) && dir() + n !== keep);
  await Promise.all(old.map((n) => FileSystem.deleteAsync(dir() + n, { idempotent: true })));
}
// 기억 검색용 임베딩 모델 (선택, P4). 권장: multilingual-e5-small GGUF(Q8_0, 126MB) — PC에서 받아 폰으로 복사 후 가져오기
// 호환 파일: keisuke-miyako/multilingual-e5-small-gguf-q8_0 (cstr 판 등은 bert.token_type_count가 없어 최신 llama.cpp에서 로드 실패)
// 주의: e5는 무관한 문장끼리도 코사인 ~0.9 (audition/RESULTS.md) → vectors.ts 임계값 재측정 전엔 켜지 말 것
export const EMBED_MIN_BYTES = 10_000_000;
export const embedPath = () => `${dir()}embed.gguf`;

export type ModelStatus = 'missing' | 'partial' | 'ready';

export async function modelStatus(): Promise<ModelStatus> {
  const info = await FileSystem.getInfoAsync(modelPath());
  if (!info.exists) return (await AsyncStorage.getItem(RESUME_KEY)) ? 'partial' : 'missing';
  return info.size >= MODEL.minBytes ? 'ready' : 'partial';
}

async function ensureDir() {
  const info = await FileSystem.getInfoAsync(dir());
  if (!info.exists) await FileSystem.makeDirectoryAsync(dir(), { intermediates: true });
}

let task: FileSystem.DownloadResumable | null = null;

// 진행률 0~1. 중단되면 resumeData를 저장해 다음에 이어받기.
export async function downloadModel(onProgress: (p: number) => void): Promise<boolean> {
  await ensureDir();
  const saved = await AsyncStorage.getItem(RESUME_KEY);
  const cb = (d: FileSystem.DownloadProgressData) =>
    d.totalBytesExpectedToWrite > 0 && onProgress(d.totalBytesWritten / d.totalBytesExpectedToWrite);
  task = saved
    ? new FileSystem.DownloadResumable(MODEL.url, modelPath(), {}, cb, JSON.parse(saved).resumeData)
    : FileSystem.createDownloadResumable(MODEL.url, modelPath(), {}, cb);
  try {
    const res = saved ? await task.resumeAsync() : await task.downloadAsync();
    if (!res || res.status >= 400) return false;
    await AsyncStorage.removeItem(RESUME_KEY);
    return (await modelStatus()) === 'ready';
  } catch {
    await pauseDownload();
    return false;
  } finally {
    task = null;
  }
}

export async function pauseDownload() {
  if (!task) return;
  try {
    const s = await task.pauseAsync();
    await AsyncStorage.setItem(RESUME_KEY, JSON.stringify(s));
  } catch {}
}

// 테스트용: PC에 있는 GGUF를 휴대폰(예: Download 폴더)에 복사한 뒤 선택해서 앱 폴더로 가져온다.
export async function importModelFromDevice(): Promise<boolean> {
  const r = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: false, type: '*/*' });
  if (r.canceled || !r.assets?.[0]) return false;
  const a = r.assets[0];
  if (!a.name.toLowerCase().endsWith('.gguf')) return false;
  await ensureDir();
  await FileSystem.deleteAsync(modelPath(), { idempotent: true });
  await dropSession(); // 다른 모델의 KV 캐시 무효
  await FileSystem.copyAsync({ from: a.uri, to: modelPath() });
  await AsyncStorage.setItem(FILE_KEY, a.name).catch(() => {});
  return (await modelStatus()) === 'ready';
}

export async function embedReady(): Promise<boolean> {
  const info = await FileSystem.getInfoAsync(embedPath());
  return info.exists && info.size >= EMBED_MIN_BYTES;
}

export async function importEmbedFromDevice(): Promise<boolean> {
  const r = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: false, type: '*/*' });
  if (r.canceled || !r.assets?.[0] || !r.assets[0].name.toLowerCase().endsWith('.gguf')) return false;
  await ensureDir();
  await FileSystem.deleteAsync(embedPath(), { idempotent: true });
  await FileSystem.copyAsync({ from: r.assets[0].uri, to: embedPath() });
  return embedReady();
}

export async function deleteEmbed() {
  await FileSystem.deleteAsync(embedPath(), { idempotent: true });
}

// 사진 이해(비전) 파일 (선택): Gemma 4 E4B용 mmproj — 권장 ggml-org/gemma-4-E4B-it-GGUF 의 mmproj-gemma-4-E4B-it-Q8_0.gguf(534MB)
// 있으면 그녀가 보낸 사진을 실제로 보고 답함, 없으면 사진 내용을 지어내지 않고 무슨 사진인지 물음 (llm.ts)
export const VISION_MIN_BYTES = 100_000_000;
export const visionPath = () => `${dir()}vision.gguf`;
export async function visionReady(): Promise<boolean> {
  const info = await FileSystem.getInfoAsync(visionPath());
  return info.exists && info.size >= VISION_MIN_BYTES;
}
export async function importVisionFromDevice(): Promise<boolean> {
  const r = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: false, type: '*/*' });
  if (r.canceled || !r.assets?.[0] || !r.assets[0].name.toLowerCase().endsWith('.gguf')) return false;
  await ensureDir();
  await FileSystem.deleteAsync(visionPath(), { idempotent: true });
  await FileSystem.copyAsync({ from: r.assets[0].uri, to: visionPath() });
  return visionReady();
}
export async function deleteVision() {
  await FileSystem.deleteAsync(visionPath(), { idempotent: true });
}

export async function deleteModel() {
  await pauseDownload();
  await AsyncStorage.removeItem(RESUME_KEY);
  await FileSystem.deleteAsync(modelPath(), { idempotent: true });
  await dropSession();
}
