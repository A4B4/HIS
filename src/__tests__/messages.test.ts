/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMessages, HISTORY, historyWindow, STEP } from '../messages';
import type { Msg } from '../logic';

const m = (sender: 'me' | 'bf', text: string, i: number): Msg => ({ id: String(i), sender, text, ts: i });

test('system + few-shot first, consecutive bubbles merged, leading assistant dropped', () => {
  const history = [m('bf', '잘 잤어?', 0), m('bf', '오늘도 화이팅', 1), m('me', '응 잘 잤어', 2), m('bf', '다행이다', 3), m('bf', '밥은?', 4), m('me', '아직', 5)];
  const out = buildMessages(history, 'ko', 'ENFJ', '하준');
  assert.equal(out[0].role, 'system');
  assert.match(out[0].content, /이름: 하준/);
  assert.equal(out[1].role, 'user'); // few-shot 시작
  const turns = out.slice(7); // system + 3쌍
  assert.deepEqual(turns, [
    { role: 'user', content: '응 잘 잤어' },
    { role: 'assistant', content: '다행이다\n밥은?' },
    { role: 'user', content: '아직' },
  ]);
  for (let i = 2; i < out.length; i++) assert.notEqual(out[i].role, out[i - 1].role);
});

test('only recent HISTORY messages used', () => {
  const history = Array.from({ length: 40 }, (_, i) => m(i % 2 ? 'bf' : 'me', `msg${i}`, i));
  const out = buildMessages(history, 'en', 'ESFP', 'Ethan');
  const texts = out.slice(7).map((x) => x.content);
  assert.ok(!texts.includes('msg0'));
  assert.equal(texts.at(-1), 'msg39');
  assert.ok(texts.length <= HISTORY + STEP);
});

test('history window start moves in steps (cache-friendly)', () => {
  const mk = (n: number) => Array.from({ length: n }, (_, i) => m(i % 2 ? 'bf' : 'me', `msg${i}`, i));
  const starts = [20, 21, 22, 23, 24, 25, 26, 27].map((n) => historyWindow(mk(n))[0].text);
  assert.equal(new Set(starts).size, 1); // 8턴 동안 같은 시작점
  assert.notEqual(historyWindow(mk(28))[0].text, starts[0]);
  assert.ok(historyWindow(mk(27)).length >= HISTORY);
});

test('note is appended as final user turn (merged if last is user)', () => {
  const bfLast = [m('me', '내일 3시 면접', 0), m('bf', '응원할게', 1)];
  const a = buildMessages(bfLast, 'ko', 'ENFJ', '하준', '[상황 안내] 면접 끝남');
  assert.deepEqual(a.at(-1), { role: 'user', content: '[상황 안내] 면접 끝남' });
  const meLast = [m('me', '집 가는 중', 0)];
  const b = buildMessages(meLast, 'ko', 'ENFJ', '하준', '[상황 안내] 면접 끝남');
  assert.equal(b.at(-1)!.content, '집 가는 중\n\n[상황 안내] 면접 끝남');
});
