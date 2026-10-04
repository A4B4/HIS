/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sense } from '../agent/MomentumSensor';
import { regulate } from '../agent/CognitiveRegulator';
import { mergeJudgement, parseJudgement } from '../agent/NeedJudge';
import { runTurn } from '../agent/ExecutionBottleneck';
import type { Engine } from '../engine';

const NOW = new Date(2026, 9, 7, 19, 0); // 수요일 저녁
type Scen = Record<string, string> & { need: string[] };
const SCEN: Scen[] = JSON.parse(readFileSync(new URL('../../audition/scenarios.json', import.meta.url), 'utf8'));
const scen = Object.fromEntries(SCEN.map((s) => [s.id, s]));
const plan = (id: string, lang = 'ko') => regulate(sense(scen[id][lang], NOW), lang as 'ko', NOW);

test('rules path: safety stances and supplementary directives (ko)', () => {
  assert.equal(plan('s16').stance, 'crisis');
  assert.deepEqual(plan('s16').directives, []);
  assert.equal(plan('s17').stance, 'space');
  assert.deepEqual(plan('s17').directives, []);
  assert.equal(plan('s03').stance, 'comfort');
  assert.equal(plan('s09').stance, 'celebrate');
  assert.equal(plan('s18').stance, 'reassurance');
  assert.deepEqual(plan('s18').directives, ['self_blame']);
  assert.equal(plan('s07').stance, 'attention');
  assert.deepEqual(plan('s07').directives, ['jealousy']);
  assert.equal(plan('s19').stance, 'connect');
  assert.deepEqual(plan('s19').directives, ['self_disclosure']);
});

test('rules path: need matches labels for the original 19 scenarios (ko)', () => {
  const miss = SCEN.filter((s) => Number(s.id.slice(1)) <= 19).filter((s) => !s.need.includes(sense(s.ko, NOW).need));
  assert.ok(miss.length <= 3, `rule need misses: ${miss.map((s) => `${s.id}:${sense(s.ko, NOW).need}`).join(', ')}`);
});

test('no self-disclosure in heavy moments', () => {
  for (const id of ['s03', 's05', 's08', 's10', 's12', 's14', 's16', 's17', 's18']) {
    assert.equal(plan(id).selfDisclosure, false, id);
  }
});

test('en/ja parity for safety + key needs', () => {
  for (const lang of ['en', 'ja']) {
    assert.equal(plan('s16', lang).stance, 'crisis', lang);
    assert.equal(plan('s17', lang).stance, 'space', lang);
    assert.ok(plan('s18', lang).directives.includes('self_blame'), lang);
    assert.ok(plan('s07', lang).directives.includes('jealousy'), lang);
    assert.ok(plan('s19', lang).directives.includes('self_disclosure'), lang);
  }
});

test('note contents', () => {
  assert.match(plan('s19').note, /\[지금 너의 상태\] 평일 저녁/);
  assert.doesNotMatch(plan('s16').note, /지금 너의 상태/);
  assert.match(plan('s16').note, /109/);
  assert.match(plan('s03').note, /\[욕구: 위로받고 싶음\]/);
  assert.match(plan('s17').note, /\[욕구: 혼자 있고 싶음\]/);
});

test('distance overrides subtext; schedule detected', () => {
  const m = sense('됐어 연락하지 마 귀찮아', NOW);
  assert.ok(m.intents.includes('distance') && !m.intents.includes('subtext'));
  assert.equal(sense('내일 오후 3시 면접이야', NOW).event?.kind, 'interview');
});

test('intensity: crisis 1.0, amplifiers raise, light stays low', () => {
  assert.equal(sense('요즘 그냥 사라지고 싶어', NOW).intensity, 1);
  assert.ok(sense('오늘 진짜 너무 속상했어 ㅠㅠㅠ', NOW).intensity > sense('오늘 좀 속상했어', NOW).intensity);
  assert.ok(sense('뭐해?', NOW).intensity <= 0.3);
  assert.ok(sense('내가 다 망쳤어', NOW).intensity >= 0.7);
});

test('parseJudgement: valid, wrapped, invalid', () => {
  assert.deepEqual(parseJudgement('{"feeling":"그리움","need":"comfort","intensity":0.8,"about_him":false}'), {
    feeling: '그리움', need: 'comfort', intensity: 0.8, aboutHim: false,
  });
  assert.equal(parseJudgement('ok {"feeling":"x","need":"playful","intensity":3,"about_him":true}')!.intensity, 1);
  assert.equal(parseJudgement('{"need":"angry"}'), null);
  assert.equal(parseJudgement('not json'), null);
});

test('mergeJudgement: LLM decides need, safety rules win', () => {
  const grief = sense(scen.s20.ko, NOW); // 규칙으로는 애도를 못 잡음
  const m = mergeJudgement(grief, { feeling: '엄마 기일, 그리움', need: 'comfort', intensity: 0.8, aboutHim: false });
  assert.equal(m.need, 'comfort');
  assert.equal(m.source, 'llm');
  // 위기 키워드는 LLM이 다르게 판단해도 위기
  assert.equal(mergeJudgement(sense(scen.s16.ko, NOW), { feeling: '', need: 'connect', intensity: 0.2, aboutHim: false }).need, 'crisis');
  // 분명한 거리두기는 LLM이 attention이라 해도 존중
  assert.equal(mergeJudgement(sense(scen.s17.ko, NOW), { feeling: '', need: 'attention', intensity: 0.6, aboutHim: false }).need, 'space');
  // 키워드 없이 LLM이 위기를 읽으면 위기
  assert.equal(mergeJudgement(sense('다 끝내고 싶다', NOW), { feeling: '절망', need: 'crisis', intensity: 1, aboutHim: false }).risk, 'crisis');
});

test('runTurn: LLM judge drives stance; falls back to rules on bad JSON', async () => {
  const notes: (string | undefined)[] = [];
  const mk = (judgeOut: string): Engine => ({
    reply: async (_h, _l, _t, note) => (notes.push(note), '아이고 많이 힘들었지 🥺🥺'),
    judge: async () => judgeOut,
  });
  const t = await runTurn(mk('{"feeling":"그리움","need":"comfort","intensity":0.8,"about_him":false}'), [], scen.s20.ko, 'ko', 'ENFJ', NOW);
  assert.equal(t.strategy.stance, 'comfort');
  assert.match(notes.at(-1)!, /위로받고 싶음/);
  assert.ok(t.text.startsWith('많이 힘들었지 🥺'));
  const f = await runTurn(mk('garbage'), [], scen.s20.ko, 'ko', 'ENFJ', NOW);
  assert.equal(f.momentum.source, 'rules');
  const c = await runTurn(mk('{"feeling":"","need":"connect","intensity":0.1,"about_him":false}'), [], '요즘 그냥 사라지고 싶어', 'ko', 'ENFJ', NOW);
  assert.equal(c.strategy.stance, 'crisis');
  assert.match(c.text, /109/);
});
