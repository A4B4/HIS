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
  assert.ok(r.startsWith('많이 힘들었지 🥺'));
  assert.match(r, /109/);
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
