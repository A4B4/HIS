import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { open, PREFIX, seal } from '../seal';

test('seal/open roundtrip, legacy plaintext passthrough, tamper detected', () => {
  const key = new Uint8Array(randomBytes(32));
  const msg = JSON.stringify([{ text: '오늘 팀장이… 😭', ts: 1 }]);
  const s = seal(key, msg, new Uint8Array(randomBytes(12)));
  assert.ok(s.startsWith(PREFIX) && !s.includes('팀장'));
  assert.equal(open(key, s), msg);
  assert.equal(open(key, '[]'), '[]'); // 암호화 전 데이터
  const bad = s.slice(0, -4) + (s.endsWith('AAAA') ? 'BBBB' : 'AAAA');
  assert.throws(() => open(key, bad));
  assert.throws(() => open(new Uint8Array(randomBytes(32)), s));
  const big = 'x'.repeat(200_000);
  assert.equal(open(key, seal(key, big, new Uint8Array(randomBytes(12)))), big);
});
