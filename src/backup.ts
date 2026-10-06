// 암호화 백업 파일(.his) 만들기·풀기. 순수 함수 (파일·공유는 backupIO.ts).
// 키 = scrypt(그녀가 정한 비밀번호, 무작위 salt) → AES-256-GCM. 폰의 Keystore 키와 별개라 새 폰에서도 복원 가능.
// 비밀번호를 잊으면 아무도(우리도) 복원할 수 없음.
import { gcm } from '@noble/ciphers/aes.js';
import { bytesToUtf8, utf8ToBytes } from '@noble/ciphers/utils.js';
import { scryptAsync } from '@noble/hashes/scrypt.js';
import { fromB64, toB64 } from './b64';

// 백업 대상 저장 키 (일정 안부는 알림 예약 id가 기기마다 달라 제외, 모델 이어받기 정보 제외)
export const BACKUP_KEYS = ['fbf.chat.v1', 'fbf.settings.v1', 'fbf.memory.v1', 'fbf.favorites.v1', 'fbf.mood.v1', 'fbf.rel.v1', 'fbf.lessons.v1', 'fbf.cal.v1'];
export const MIN_PASS = 8;
const KDF = { N: 2 ** 14, r: 8, p: 1, dkLen: 32 }; // PC(V8) 약 1초, 폰 수 초. 비동기 계산이라 화면은 안 멈춤 (N은 파일에 기록 → 나중에 조정 가능)

export interface BackupFile {
  app: 'his';
  v: 1;
  kdf: { name: 'scrypt'; N: number; r: number; p: number; salt: string };
  nonce: string;
  data: string;
}

export async function packBackup(items: Record<string, string>, pass: string, salt: Uint8Array, nonce: Uint8Array, now = Date.now()): Promise<string> {
  if (pass.length < MIN_PASS) throw new Error('weak-pass');
  const key = await scryptAsync(pass, salt, { ...KDF, asyncTick: 20 });
  const plain = JSON.stringify({ exportedAt: now, items });
  const file: BackupFile = {
    app: 'his',
    v: 1,
    kdf: { name: 'scrypt', N: KDF.N, r: KDF.r, p: KDF.p, salt: toB64(salt) },
    nonce: toB64(nonce),
    data: toB64(gcm(key, nonce).encrypt(utf8ToBytes(plain))),
  };
  return JSON.stringify(file);
}

// 비밀번호가 틀리거나 파일이 손상되면 'bad-pass', 형식이 다르면 'bad-file'
export async function unpackBackup(text: string, pass: string): Promise<{ exportedAt: number; items: Record<string, string> }> {
  let f: BackupFile;
  try {
    f = JSON.parse(text);
  } catch {
    throw new Error('bad-file');
  }
  if (f?.app !== 'his' || f.v !== 1 || f.kdf?.name !== 'scrypt') throw new Error('bad-file');
  if (f.kdf.N > 2 ** 18) throw new Error('bad-file'); // 악성 파일로 기기 멈추게 하기 방지
  const key = await scryptAsync(pass, fromB64(f.kdf.salt), { N: f.kdf.N, r: f.kdf.r, p: f.kdf.p, dkLen: 32, asyncTick: 20 });
  let plain: string;
  try {
    plain = bytesToUtf8(gcm(key, fromB64(f.nonce)).decrypt(fromB64(f.data)));
  } catch {
    throw new Error('bad-pass');
  }
  const body = JSON.parse(plain);
  const items: Record<string, string> = {};
  for (const k of BACKUP_KEYS) if (typeof body.items?.[k] === 'string') items[k] = body.items[k]; // 알려진 키만 복원
  return { exportedAt: Number(body.exportedAt) || 0, items };
}

export const backupFileName = (now = new Date()) =>
  `HIS-backup-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}.his`;
