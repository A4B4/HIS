// P4 의미 검색 (선택): 기억 문장 임베딩을 int8로 줄여 저장(항목당 384바이트급), 코사인 유사도로 꺼내기 점수에 가산.
// 임베딩 모델 파일이 있을 때만 쓰임. 없으면 규칙 꺼내기(logic.ts)만. 순수 함수.
import { fromB64, toB64 } from '../seal';

export type VecMap = Record<string, { t: string; v: string }>; // 기억 id → {임베딩한 문장, int8 base64}

// 실측 전 기본값 (multilingual-e5 계열 코사인 분포 기준). 기기·오디션 실측 후 조정
export const SEM_MIN = 0.8; // 이 이상부터 가산
export const SEM_FULL = 0.9; // 이 이상이면 최대 가산(주제어 일치와 같은 3점)

export function normalize(v: number[]): number[] {
  const n = Math.hypot(...v) || 1;
  return v.map((x) => x / n);
}

export function quantize(v: number[]): string {
  const u = normalize(v);
  const b = new Uint8Array(u.length);
  for (let i = 0; i < u.length; i++) b[i] = (Math.max(-127, Math.min(127, Math.round(u[i] * 127))) + 256) % 256;
  return toB64(b);
}

export function dequantize(s: string): number[] {
  return Array.from(fromB64(s), (x) => (x > 127 ? x - 256 : x) / 127);
}

export function cosine(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

export function semanticBonus(cos: number): number {
  return Math.max(0, Math.min(1, (cos - SEM_MIN) / (SEM_FULL - SEM_MIN))) * 3;
}

// 임베딩이 없거나 문장이 바뀐 기억
export function staleIds(items: { id: string; text: string }[], vecs: VecMap): string[] {
  return items.filter((m) => vecs[m.id]?.t !== m.text).map((m) => m.id);
}
