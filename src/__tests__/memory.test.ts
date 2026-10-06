import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyStore, mergeMemories, memoryNote, recallMemories, threadToAsk, type MemoryStore } from '../memory/logic';
import { buildReflectMessages, parseReflection, pendingMsgs } from '../memory/reflect';
import { buildMessages } from '../messages';
import { runTurn } from '../agent/ExecutionBottleneck';
import type { Engine } from '../engine';
import type { Msg } from '../logic';

const H = 3_600_000;
const NOW = new Date(2026, 9, 7, 19, 0).getTime();

const seeded = (): MemoryStore =>
  mergeMemories(
    emptyStore(),
    {
      memories: [
        { kind: 'person', key: '팀장', text: '팀장이 회의 때마다 그녀 의견을 무시한다', weight: 3 },
        { kind: 'like', key: '떡볶이', text: '엽기떡볶이를 제일 좋아한다', weight: 2 },
        { kind: 'thread', key: '민지', text: '절친 민지랑 크게 싸워서 연락 안 하는 중', weight: 3 },
      ],
      resolved: [],
    },
    NOW - 30 * H,
  );

test('merge: same kind+key updates, resolved closes thread', () => {
  let s = seeded();
  assert.equal(s.items.length, 3);
  s = mergeMemories(s, { memories: [{ kind: 'like', key: '떡볶이 ', text: '로제떡볶이로 바뀜', weight: 1 }], resolved: ['민지'] }, NOW);
  assert.equal(s.items.length, 3);
  const like = s.items.find((m) => m.kind === 'like')!;
  assert.equal(like.text, '로제떡볶이로 바뀜');
  assert.equal(like.weight, 2); // 중요도는 낮추지 않음
  assert.equal(s.items.find((m) => m.kind === 'thread')!.open, false);
});

test('recall: key hit only, no forced recall', () => {
  const s = seeded();
  assert.deepEqual(recallMemories(s, '오늘도 팀장이 내 말 끊었어', NOW).map((m) => m.key), ['팀장']);
  assert.equal(recallMemories(s, '오늘 날씨 좋다', NOW).length, 0);
  assert.match(memoryNote(recallMemories(s, '팀장 진짜 싫어', NOW), 'ko'), /^\[네가 기억하는.*\n- 팀장이 회의/);
  assert.equal(memoryNote([], 'ko'), '');
});

test('threadToAsk: open, important, quiet >20h, not asked in 3 days', () => {
  const s = seeded();
  assert.equal(threadToAsk(s, NOW)?.key, '민지');
  assert.equal(threadToAsk(s, NOW - 20 * H), null); // 방금 말한 일은 묻지 않음
  const asked = { ...s, items: s.items.map((m) => (m.kind === 'thread' ? { ...m, askedAt: NOW - H } : m)) };
  assert.equal(threadToAsk(asked, NOW), null);
});

test('parseReflection validates and clamps', () => {
  const ex = parseReflection('{"memories":[{"kind":"thread","key":"이직","text":"이직 면접 결과 기다리는 중","weight":5},{"kind":"bogus","key":"x","text":"y","weight":1}],"resolved":["민지"]}');
  assert.deepEqual(ex, { memories: [{ kind: 'thread', key: '이직', text: '이직 면접 결과 기다리는 중', weight: 3 }], resolved: ['민지'] });
  assert.equal(parseReflection('nope'), null);
});

test('reflect: pending since last pass, shares system+few-shot prefix with replies', () => {
  const msgs: Msg[] = [
    { id: '1', sender: 'me', text: '옛날 얘기', ts: NOW - 5 * H },
    { id: '2', sender: 'me', text: '민지랑 화해했어!', ts: NOW - H },
    { id: '3', sender: 'bf', text: '진짜? 다행이다', ts: NOW - H + 1000 },
  ];
  const s = { ...seeded(), reflectedUpTo: NOW - 2 * H };
  const p = pendingMsgs(msgs, s);
  assert.deepEqual(p.map((m) => m.id), ['2', '3']);
  assert.equal(pendingMsgs([msgs[2]], emptyStore()).length, 0); // 그녀 말이 없으면 건너뜀
  const r = buildReflectMessages(p, s, 'ko', 'ENFJ', '하준');
  const base = buildMessages([], 'ko', 'ENFJ', '하준');
  assert.deepEqual(r.slice(0, base.length), base);
  const task = r[r.length - 1].content as string;
  assert.match(task, /in Korean/);
  assert.match(task, /OPEN THREADS:\n민지 — /);
  assert.match(task, /She: 민지랑 화해했어!\nMe: 진짜\? 다행이다/);
});

test('runTurn: memory goes into note, never in crisis', async () => {
  const notes: (string | undefined)[] = [];
  const fake: Engine = { reply: async (_h, _l, _t, note) => (notes.push(note), '응') };
  const h: Msg[] = [{ id: '1', sender: 'me', text: 'x', ts: NOW }];
  await runTurn(fake, h, '팀장 또 그래', 'ko', 'ENFJ', new Date(NOW), false, '[기억]\n- 팀장');
  assert.match(notes[0]!, /\[기억\]\n- 팀장$/);
  await runTurn(fake, h, '요즘 그냥 사라지고 싶어', 'ko', 'ENFJ', new Date(NOW), false, '[기억]\n- 팀장');
  assert.doesNotMatch(notes[1]!, /기억/);
});

test('keyMatch: partial subject in long keys (audition m07/m08)', async () => {
  const { keyMatch } = await import('../memory/logic');
  assert.equal(keyMatch('팀장', '오늘도 팀장이'), 3);
  assert.equal(keyMatch('親友のゆき', 'ゆきからLINE来た'), 2.5);
  assert.equal(keyMatch('転職面接', '面接の結果まだ来ない'), 2.5);
  assert.equal(keyMatch('roommate Mina', 'Mina found a place'), 2.5);
  assert.equal(keyMatch('코코', '오늘 날씨 좋다'), 0);
});

test('implied threads from person memories (audition mem2 m02/m05/m07); recall "親友 ゆき"', async () => {
  const { addImpliedThreads } = await import('../memory/logic');
  const ex = addImpliedThreads({
    memories: [
      { kind: 'person', key: '민지', text: '민지랑 크게 싸웠어', weight: 3 },
      { kind: 'person', key: '親友 ゆき', text: '約束すっぽかされたの。', weight: 3 },
      { kind: 'person', key: 'Mina', text: 'Mina, my roommate, is moving out next month', weight: 3 },
      { kind: 'person', key: '수진', text: '수진이는 대학 동기', weight: 2 },
    ],
    resolved: [],
  });
  assert.deepEqual(ex.memories.filter((m) => m.kind === 'thread').map((m) => m.key), ['민지', '親友 ゆき', 'Mina']);
  const s = mergeMemories(emptyStore(), ex, NOW - 2 * 86_400_000);
  const got = recallMemories(s, 'ゆきからLINE来た', NOW);
  assert.ok(got.some((m) => m.key === '親友 ゆき'));
  assert.equal(new Set(got.map((m) => m.text)).size, got.length); // 같은 문장 중복 없음
});

test('reflection works oldest-first in chunks of 24 and never stalls on bf-only stretches', async () => {
  const { pendingMsgs } = await import('../memory/reflect');
  const { emptyStore } = await import('../memory/logic');
  const mk = (n: number, who: (i: number) => 'me' | 'bf') => Array.from({ length: n }, (_, i) => ({ id: String(i), sender: who(i), text: `m${i}`, ts: i + 1 }));
  const chat = mk(60, (i) => (i % 2 ? 'bf' : 'me'));
  const first = pendingMsgs(chat, emptyStore());
  assert.equal(first.length, 24);
  assert.equal(first[0].text, 'm0'); // 오래된 것부터
  const next = pendingMsgs(chat, { ...emptyStore(), reflectedUpTo: first.at(-1)!.ts });
  assert.equal(next[0].text, 'm24'); // 이어서
  const bfFirst = [...mk(30, () => 'bf'), ...mk(5, () => 'me').map((m, i) => ({ ...m, id: `x${i}`, ts: 100 + i }))];
  const p = pendingMsgs(bfFirst, emptyStore());
  assert.ok(p.some((m) => m.sender === 'me')); // 남친 말 30개 뒤의 그녀 말까지 도달
  assert.deepEqual(pendingMsgs(mk(10, () => 'bf'), emptyStore()), []);
});
