/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyMood, planPacing, remainingThink, PROFILES } from '../pacing';

test('classifyMood', () => {
  assert.equal(classifyMood('요즘 그냥 사라지고 싶어'), 'crisis');
  assert.equal(classifyMood('오늘 팀장님한테 혼나서 너무 속상했어'), 'heavy');
  assert.equal(classifyMood('나 면접 붙었어!!!'), 'excited');
  assert.equal(classifyMood('뭐해?'), 'light');
  assert.equal(classifyMood('오늘 점심에 회사 근처에서 새로 생긴 파스타집 가봤는데'), 'neutral');
  assert.equal(classifyMood('I cried all night'), 'heavy');
  assert.equal(classifyMood('今日ほんとに疲れた'), 'heavy');
});

test('heavy thinks longer and types slower than light', () => {
  const mid = () => 0.5;
  const bubbles = ['오늘 진짜 고생 많았어.', '내가 옆에 있을게'];
  const h = planPacing('너무 속상해', bubbles, mid);
  const l = planPacing('뭐해?', bubbles, mid);
  assert.ok(h.think >= 2500 && h.think <= 4000);
  assert.ok(l.think < 1000);
  assert.ok(h.typing[0] > l.typing[0]);
  assert.ok(h.gaps[0] > l.gaps[0]);
  assert.equal(h.gaps.at(-1), 0);
});

test('crisis does not wait as long as heavy', () => {
  assert.ok(PROFILES.crisis.think[1] < PROFILES.heavy.think[0]);
});

test('bubble typing time clamped to profile bounds', () => {
  const p = planPacing('뭐해?', ['ㅇ', 'x'.repeat(500)], () => 0.5);
  assert.equal(p.typing[0], PROFILES.light.bubble[0]);
  assert.equal(p.typing[1], PROFILES.light.bubble[1]);
});

test('generation time is subtracted from think time', () => {
  const p = planPacing('너무 속상해', [], () => 0.5);
  assert.equal(remainingThink(p, 1000), p.think - 1000);
  assert.equal(remainingThink(p, 99999), 0);
});

test('intensity steers think time: heavier waits longer, more excited replies faster', () => {
  const r = () => 0.5;
  assert.ok(planPacing('너무 속상해', [], r, 0.9).think > planPacing('너무 속상해', [], r, 0.6).think);
  assert.ok(planPacing('합격했어!!', [], r, 0.9).think < planPacing('합격했어!!', [], r, 0.6).think);
});
