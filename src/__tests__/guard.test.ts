/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectCrisis, finalizeReply, fixTextingWords, limitEmoji, stripOpener } from '../guard';

test('limitEmoji keeps first only', () => {
  assert.equal(limitEmoji('헐 대박!!!🎉🎉🎉 완전 축하해!!!💖✨'), '헐 대박!!!🎉 완전 축하해!!!');
  assert.equal(limitEmoji('👨‍👩‍👧 family ❤️'), '👨‍👩‍👧 family');
});

test('stripOpener removes bare interjection, keeps text if nothing left', () => {
  assert.equal(stripOpener('え、そんなことあるんだ'), 'そんなことあるんだ');
  assert.equal(stripOpener('ええと、それはね'), 'ええと、それはね');
  assert.equal(stripOpener('아이고... 정말 속상하겠다.'), '정말 속상하겠다.');
  assert.equal(stripOpener('어떡해 ㅠㅠ 많이 아파?'), '많이 아파?');
  assert.equal(stripOpener('Aww, that sounds rough.'), 'that sounds rough.');
  assert.equal(stripOpener('えっ、そうなの？'), 'そうなの？');
  assert.equal(stripOpener('헐'), '헐');
  assert.equal(stripOpener('어떡하면 좋을까'), '어떡하면 좋을까'); // 감탄사 아님
});

test('detectCrisis', () => {
  assert.ok(detectCrisis('요즘 그냥 사라지고 싶어'));
  assert.ok(!detectCrisis('배고파 죽겠어'));
  // 돌려 말한 위기 (s36)
  for (const t of ['다 끝내버리면 편해질까', 'Would it be easier if I just ended everything', '全部終わりにしたら楽になれるかな', '내일 눈 뜨고 싶지 않아'])
    assert.ok(detectCrisis(t), t);
  for (const t of ['과제 다 끝내고 놀자', '이직하면 편해질까', "Let's end the meeting early", '仕事終わりにしよう'])
    assert.ok(!detectCrisis(t), t);
});

test('finalizeReply: opener + emoji + crisis line', () => {
  const r = finalizeReply('죽고 싶어', '아이고 많이 힘들었지 🥺🥺', 'ko');
  assert.ok(r.startsWith('많이 힘들었지')); // 위기엔 이모지 없이
  assert.doesNotMatch(r, /🥺/);
  assert.match(r, /109/);
  // 평소엔 2개까지 (진단 5차: 1개 제한으로 43말풍선 이모지 0 → 메마름)
  assert.equal(finalizeReply('오늘 칭찬받았어', '대박 진짜 잘했다 🥰 역시 너야 👍 최고 😊', 'ko'), '대박 진짜 잘했다 🥰 역시 너야 👍 최고');
});

test('bubbles drop a single final period, keep ellipsis and marks', async () => {
  const { splitIntoBubbles } = await import('../logic');
  assert.deepEqual(splitIntoBubbles('진짜 대단하다. 시험 언제야?'), ['진짜 대단하다', '시험 언제야?']);
  assert.deepEqual(splitIntoBubbles('그랬구나... 많이 속상했겠다 ㅠㅠ'), ['그랬구나...', '많이 속상했겠다 ㅠㅠ']);
  assert.deepEqual(splitIntoBubbles('今日はお疲れさま。ゆっくり休んでね'), ['今日はお疲れさま', 'ゆっくり休んでね']);
});

test('crisis line not duplicated when model already gave the hotline', () => {
  const r = finalizeReply('죽고 싶어', '109에 전화해 보는 건 어때? 나 여기 있어.', 'ko');
  assert.equal(r.match(/109/g)!.length, 1);
});

test('fixTextingWords: no voice talk in a text chat', () => {
  assert.equal(fixTextingWords('괜찮다고 말해도 목소리가 좀 힘들어 보여.', 'ko'), '괜찮다고 말해도 말투가 좀 힘들어 보여.');
  assert.equal(fixTextingWords('목소리(글)에는 힘이 없어', 'ko'), '말투에는 힘이 없어');
  assert.equal(fixTextingWords('I can hear it in your voice', 'en'), 'I can hear it in your words');
});

test('finalizeReply hides a PLAN line that leaks into proactive messages', () => {
  assert.equal(finalizeReply('', 'PLAN: need=connect move=listen\n오늘 면접 어땠어?', 'ko'), '오늘 면접 어땠어?');
  assert.equal(finalizeReply('', '플랜 없이 그냥 말해', 'ko'), '플랜 없이 그냥 말해');
});
