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
  const history = Array.from({ length: 60 }, (_, i) => m(i % 2 ? 'bf' : 'me', `msg${i}`, i));
  const out = buildMessages(history, 'en', 'ESFP', 'Ethan');
  const texts = out.slice(7).map((x) => x.content);
  assert.ok(!texts.includes('msg0'));
  assert.equal(texts.at(-1), 'msg59');
  assert.ok(texts.length <= HISTORY + STEP);
});

test('history window start moves in steps (cache-friendly), capped by length', () => {
  const mk = (n: number, len = 6) => Array.from({ length: n }, (_, i) => m(i % 2 ? 'bf' : 'me', `msg${i}`.padEnd(len, '.'), i));
  const starts = Array.from({ length: STEP }, (_, k) => historyWindow(mk(48 + k))[0].text);
  assert.equal(new Set(starts).size, 1); // STEP(24)개 말풍선 동안 같은 시작점
  assert.notEqual(historyWindow(mk(48 + STEP))[0].text, starts[0]);
  assert.ok(historyWindow(mk(47)).length >= HISTORY);
  // 긴 메시지가 많으면 글자 상한(2400자) 안으로 12개씩 더 잘림, 최소 12개는 남김
  const long = historyWindow(mk(40, 150));
  assert.ok(long.reduce((n, x) => n + x.text.length, 0) <= 2400 || long.length <= 12);
  assert.ok(long.length >= 12);
});

test('note is appended as final user turn (merged if last is user)', () => {
  const bfLast = [m('me', '내일 3시 면접', 0), m('bf', '응원할게', 1)];
  const a = buildMessages(bfLast, 'ko', 'ENFJ', '하준', '[상황 안내] 면접 끝남');
  assert.deepEqual(a.at(-1), { role: 'user', content: '[상황 안내] 면접 끝남' });
  const meLast = [m('me', '집 가는 중', 0)];
  const b = buildMessages(meLast, 'ko', 'ENFJ', '하준', '[상황 안내] 면접 끝남');
  assert.equal(b.at(-1)!.content, '집 가는 중\n\n[상황 안내] 면접 끝남');
});

test('her name: Korean call forms, extraction from her answer, system prompt', async () => {
  const { askName, extractCallName, koCall, setHerName, systemPrompt } = await import('../persona');
  const { splitIntoBubbles } = await import('../logic');
  assert.deepEqual(koCall('지은'), { voc: '지은아', subj: '지은이' });
  assert.deepEqual(koCall('수아'), { voc: '수아야', subj: '수아' });
  assert.deepEqual(koCall('Jenny'), { voc: 'Jenny', subj: 'Jenny' });
  const cases: [string, string | null][] = [
    ['지은', '지은'], ['지은이라고 불러줘', '지은'], ['그냥 지은이라고 불러주면 좋겠어 ㅎㅎ', '지은'], ['지은이야!', '지은'],
    ['수아라고 해', '수아'], ['수아야', '수아'], ['지은이로 불러', '지은'], ['공주님으로 불러줘 ㅋㅋ', '공주님'], ['자기야', '자기'],
    ['난희', '난희'], ['내 이름은 민지야', '민지'], ['call me Jen please', 'Jen'], ["I'm Jenny", 'Jenny'], ['Imogen', 'Imogen'],
    ['ゆきって呼んで', 'ゆき'], ['ゆきちゃんでいいよ', 'ゆきちゃん'],
    ['아무거나', null], ['왜?', null], ['오늘 회사에서 진짜 짜증나는 일 있었어', null], ['ㅋㅋㅋ', null],
    ['❤️', null], ['이제 일어났으려나?', null], ['안녕', null], // 진단 1006-1725: 질문·인사가 이름으로 저장됨
  ];
  for (const [input, want] of cases) assert.equal(extractCallName(input), want, input);
  // 질문 말풍선이 그대로 마지막 말풍선이어야 send()가 답을 알아봄
  for (const q of Object.values(askName)) assert.equal(splitIntoBubbles(q.join('\n')).at(-1), q[q.length - 1]);
  setHerName('지은');
  assert.match(systemPrompt('ko', 'ENFJ', '하준'), /그녀 이름: 지은\..*"지은아".*"지은이"/);
  assert.match(systemPrompt('ja', 'ENFJ', '湊'), /彼女の名前: 지은。.*「지은」/);
  setHerName('');
  assert.doesNotMatch(systemPrompt('ko', 'ENFJ', '하준'), /그녀 이름/);
});
