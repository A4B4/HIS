/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { circadianBlock, slotFor } from '../circadian';

test('slotFor by weekday/time', () => {
  assert.equal(slotFor(new Date(2026, 9, 7, 8, 0)), 'weekday_morning'); // 수
  assert.equal(slotFor(new Date(2026, 9, 7, 12, 30)), 'weekday_lunch');
  assert.equal(slotFor(new Date(2026, 9, 7, 15, 0)), 'weekday_afternoon');
  assert.equal(slotFor(new Date(2026, 9, 7, 19, 0)), 'weekday_evening');
  assert.equal(slotFor(new Date(2026, 9, 7, 21, 0)), 'night');
  assert.equal(slotFor(new Date(2026, 9, 7, 23, 30)), 'late_night');
  assert.equal(slotFor(new Date(2026, 9, 8, 3, 0)), 'late_night');
  assert.equal(slotFor(new Date(2026, 9, 10, 14, 0)), 'weekend_day'); // 토
  assert.equal(slotFor(new Date(2026, 9, 10, 21, 0)), 'night');
});

test('circadianBlock has label and status', () => {
  assert.match(circadianBlock('ko', new Date(2026, 9, 7, 19, 0)), /^\[지금 너의 상태\] 평일 저녁/);
  assert.match(circadianBlock('ja', new Date(2026, 9, 10, 14, 0)), /^\[今の君の状態\] 週末/);
});
