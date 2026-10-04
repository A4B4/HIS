import { test } from 'node:test';
import assert from 'node:assert/strict';
import { styleNote, styleTraits } from '../style';
import { favoriteFrom, shotsByLang, toggleFavorite } from '../favorites';
import { buildMessages } from '../messages';
import { buildReflectMessages } from '../memory/reflect';
import { emptyStore } from '../memory/logic';
import { fewShot, setPersonalShots } from '../persona';
import type { Msg } from '../logic';

const her = (texts: string[]): Msg[] => texts.map((text, i) => ({ id: `m${i}`, sender: 'me', text, ts: i }));

test('style: short + laugh + no emoji; needs 8+ messages', () => {
  const short = her(['ㅋㅋ 뭐해', '나 집', 'ㅋㅋㅋ 배고파', '응응', '졸려 ㅋㅋ', '아 몰라', 'ㅋㅋ 진짜?', '헐 대박']);
  assert.deepEqual(styleTraits(short, 'ko'), ['short', 'laugh', 'no_emoji']);
  assert.match(styleNote(short, 'ko'), /^\[그녀의 말투.*\] 짧게 끊어서 말함.*ㅋㅋ·ㅎㅎ.*이모지 거의 안 씀/);
  assert.equal(styleNote(short.slice(0, 7), 'ko'), '');
  const emoji = her(Array(8).fill('오늘 진짜 재밌었어 너무 좋았어 🥰'));
  assert.ok(styleTraits(emoji, 'ko').includes('emoji'));
});

test('favorite: liked bubble → [her group, his group]; skip first-talk', () => {
  const msgs: Msg[] = [
    { id: 'b0', sender: 'bf', text: '잘 잤어?', ts: 0 },
    { id: 'u1', sender: 'me', text: '발표 망했어', ts: 1 },
    { id: 'u2', sender: 'me', text: 'ㅠㅠ', ts: 2 },
    { id: 'b1', sender: 'bf', text: '진짜 고생했어.', ts: 3 },
    { id: 'b2', sender: 'bf', text: '오늘은 나한테 기대.', ts: 4 },
  ];
  assert.deepEqual(favoriteFrom(msgs, 'b2', 'ko'), { id: 'b2', lang: 'ko', user: '발표 망했어\nㅠㅠ', reply: '진짜 고생했어.\n오늘은 나한테 기대.' });
  assert.equal(favoriteFrom(msgs, 'b0', 'ko'), null);
  // 그녀 메시지 뒤에 늦게 도착한 선톡 말풍선은 답장 묶음에서 빠짐
  const late: Msg[] = [msgs[1], { id: 'p', sender: 'bf', text: '자기 전에 얘기하고 싶었어', ts: 2, proactive: true }, msgs[3]];
  assert.equal(favoriteFrom(late, 'b1', 'ko')?.reply, '진짜 고생했어.');
  assert.equal(favoriteFrom(late, 'p', 'ko'), null);
  let list = toggleFavorite([], msgs, 'b1', 'ko');
  assert.equal(list.length, 1);
  list = toggleFavorite(list, msgs, 'b1', 'ko');
  assert.equal(list.length, 0);
});

test('personal shots appended after common few-shot, same prefix for reply and reflect', () => {
  const msgs = her(['a', 'b']);
  setPersonalShots(shotsByLang([{ id: 'x', lang: 'ko', user: '발표 망했어', reply: '오늘은 나한테 기대.' }]));
  try {
    const m = buildMessages(msgs, 'ko', 'ENFJ', '하준');
    const n = 1 + fewShot.ko.length * 2;
    assert.deepEqual(m.slice(n, n + 2).map((x) => x.content), ['발표 망했어', '오늘은 나한테 기대.']);
    const r = buildReflectMessages(msgs, emptyStore(), 'ko', 'ENFJ', '하준');
    assert.deepEqual(r.slice(0, n + 2), m.slice(0, n + 2));
    assert.equal(buildMessages(msgs, 'en', 'ENFJ', 'E').length, 1 + fewShot.en.length * 2 + 1); // 다른 언어엔 안 붙음 (+그녀 턴 1)
  } finally {
    setPersonalShots({});
  }
});
