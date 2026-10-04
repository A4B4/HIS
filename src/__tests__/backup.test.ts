import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { backupFileName, packBackup, unpackBackup } from '../backup';

const rb = (n: number) => new Uint8Array(randomBytes(n));

test('backup: roundtrip, wrong pass, unknown keys dropped, weak pass refused', async () => {
  const items = { 'fbf.chat.v1': JSON.stringify([{ text: '민지랑 화해했어' }]), 'fbf.memory.v1': '{"items":[]}', 'evil.key': 'x' };
  const file = await packBackup(items, 'correct horse', rb(16), rb(12), 123);
  assert.ok(!file.includes('민지'));
  const out = await unpackBackup(file, 'correct horse');
  assert.equal(out.exportedAt, 123);
  assert.deepEqual(Object.keys(out.items).sort(), ['fbf.chat.v1', 'fbf.memory.v1']);
  assert.equal(out.items['fbf.chat.v1'], items['fbf.chat.v1']);
  await assert.rejects(unpackBackup(file, 'wrong horse!'), /bad-pass/);
  await assert.rejects(unpackBackup('{"app":"x"}', 'correct horse'), /bad-file/);
  await assert.rejects(packBackup(items, 'short', rb(16), rb(12)), /weak-pass/);
  assert.equal(backupFileName(new Date(2026, 9, 5)), 'HIS-backup-20261005.his');
});
