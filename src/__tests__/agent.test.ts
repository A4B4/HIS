/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sense } from '../agent/MomentumSensor';
import { regulate } from '../agent/CognitiveRegulator';
import { runTurn } from '../agent/ExecutionBottleneck';
import type { Engine } from '../engine';

const NOW = new Date(2026, 9, 7, 19, 0); // 수요일 저녁
const scen: Record<string, Record<string, string>> = Object.fromEntries(
  JSON.parse(readFileSync(new URL('../../audition/scenarios.json', import.meta.url), 'utf8')).map((s: { id: string }) => [s.id, s]),
);
const plan = (id: string, lang = 'ko') => regulate(sense(scen[id][lang], NOW), lang as 'ko', NOW);

test('scenario → stance/directives (ko)', () => {
  assert.equal(plan('s16').stance, 'crisis');
  assert.deepEqual(plan('s16').directives, []);
  assert.equal(plan('s17').stance, 'distance');
  assert.deepEqual(plan('s17').directives, []);
  assert.equal(plan('s03').stance, 'comfort');
  assert.equal(plan('s09').stance, 'celebrate');
  assert.deepEqual(plan('s18').directives, ['self_blame']);
  assert.deepEqual(plan('s13').directives, ['complaint']);
  assert.deepEqual(plan('s02').directives, ['reassure_check']);
  assert.deepEqual(plan('s07').directives, ['jealousy']);
  assert.deepEqual(plan('s06').directives, ['anniversary']);
  assert.deepEqual(plan('s09').directives, []); // 축하는 태세 지침으로
  assert.deepEqual(plan('s04').directives, ['appearance']);
  assert.deepEqual(plan('s19').directives, ['self_disclosure']);
});

test('no self-disclosure in heavy moments', () => {
  for (const id of ['s03', 's05', 's08', 's10', 's11', 's12', 's14', 's16', 's17', 's18']) {
    assert.equal(plan(id).selfDisclosure, false, id);
  }
});

test('en/ja parity for key intents', () => {
  for (const lang of ['en', 'ja']) {
    assert.equal(plan('s16', lang).stance, 'crisis', lang);
    assert.equal(plan('s17', lang).stance, 'distance', lang);
    assert.ok(plan('s18', lang).directives.includes('self_blame'), lang);
    assert.ok(plan('s07', lang).directives.includes('jealousy'), lang);
    assert.ok(plan('s19', lang).directives.includes('self_disclosure'), lang);
  }
});

test('self_disclosure note carries circadian state; crisis note has no self talk', () => {
  assert.match(plan('s19').note, /\[지금 너의 상태\] 평일 저녁/);
  assert.doesNotMatch(plan('s16').note, /지금 너의 상태/);
  assert.match(plan('s16').note, /109/);
  assert.match(plan('s03').note, /\[태세: 위로\]/);
  assert.match(plan('s17').note, /\[태세: 거리두기\]/);
});

test('distance overrides subtext; schedule detected', () => {
  const m = sense('됐어 연락하지 마 귀찮아', NOW);
  assert.ok(m.intents.includes('distance') && !m.intents.includes('subtext'));
  assert.equal(sense('내일 오후 3시 면접이야', NOW).event?.kind, 'interview');
});

test('runTurn: note passed to engine, guard applied', async () => {
  let seen: string | undefined;
  const engine: Engine = { reply: async (_h, _l, _t, note) => ((seen = note), '아이고 많이 힘들었지 🥺🥺') };
  const t = await runTurn(engine, [], '요즘 그냥 사라지고 싶어', 'ko', 'ENFJ', NOW);
  assert.match(seen!, /이번 메시지 판단/);
  assert.ok(t.text.startsWith('많이 힘들었지 🥺'));
  assert.match(t.text, /109/);
  assert.equal(t.strategy.stance, 'crisis');
});

test('intensity: crisis 1.0, amplifiers raise, light stays low', () => {
  assert.equal(sense('요즘 그냥 사라지고 싶어', NOW).intensity, 1);
  const mild = sense('오늘 좀 속상했어', NOW).intensity;
  const strong = sense('오늘 진짜 너무 속상했어 ㅠㅠㅠ', NOW).intensity;
  assert.ok(strong > mild, `${strong} > ${mild}`);
  assert.ok(sense('뭐해?', NOW).intensity <= 0.3);
  assert.ok(sense('내가 다 망쳤어', NOW).intensity >= 0.7);
});
