// 저장 데이터 암호화 (AES-256-GCM, @noble/ciphers 순수 JS). 키 관리는 kv.ts(Android Keystore 기반 secure-store).
// 형식: "enc1:" + base64(nonce 12바이트 | 암호문+태그). 순수 함수 → 테스트 가능.
import { gcm } from '@noble/ciphers/aes.js';
import { bytesToUtf8, utf8ToBytes } from '@noble/ciphers/utils.js';

export const PREFIX = 'enc1:';

export function toB64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

export function fromB64(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function seal(key: Uint8Array, plain: string, nonce: Uint8Array): string {
  const ct = gcm(key, nonce).encrypt(utf8ToBytes(plain));
  const out = new Uint8Array(nonce.length + ct.length);
  out.set(nonce);
  out.set(ct, nonce.length);
  return PREFIX + toB64(out);
}

// 암호화 안 된 옛 데이터는 그대로 반환 (다음 저장 때 암호화됨). 위조·키 불일치면 예외
export function open(key: Uint8Array, stored: string): string {
  if (!stored.startsWith(PREFIX)) return stored;
  const b = fromB64(stored.slice(PREFIX.length));
  return bytesToUtf8(gcm(key, b.subarray(0, 12)).decrypt(b.subarray(12)));
}
