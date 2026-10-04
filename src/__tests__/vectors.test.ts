import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cosine, dequantize, quantize, semanticBonus, staleIds } from '../memory/vectors';
import { emptyStore, mergeMemories, recallMemories } from '../memory/logic';

test('int8 vectors keep cosine close; bonus ramps 0.8→0.9', () => {
  const a = Array.from({ length: 384 }, (_, i) => Math.sin(i));
  const b = a.map((x, i) => x + 0.3 * Math.cos(i * 7));
  const exact = cosine(a, b);
  assert.ok(Math.abs(cosine(dequantize(quantize(a)), dequantize(quantize(b))) - exact) < 0.01);
  assert.equal(semanticBonus(0.7), 0);
  assert.equal(semanticBonus(0.95), 3);
  assert.ok(Math.abs(semanticBonus(0.85) - 1.5) < 1e-9);
  assert.deepEqual(staleIds([{ id: 'x', text: 'a' }, { id: 'y', text: 'b' }], { x: { t: 'a', v: '' } }), ['y']);
});

test('semantic match recalls without shared words ("그 사람" → 팀장)', () => {
  const s = mergeMemories(emptyStore(), { memories: [{ kind: 'person', key: '팀장', text: '팀장이 회의 때마다 의견을 무시한다', weight: 2 }], resolved: [] }, 0);
  const v = Array.from({ length: 16 }, (_, i) => i + 1);
  const vecs = { [s.items[0].id]: { t: s.items[0].text, v: quantize(v) } };
  assert.equal(recallMemories(s, '그 사람 오늘도 그러더라', 1000).length, 0);
  assert.equal(recallMemories(s, '그 사람 오늘도 그러더라', 1000, 3, { q: v, vecs }).length, 1);
});
