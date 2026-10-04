/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractEvent, sameEvent } from '../schedule';

// 기준: 2026-10-07(수) 10:00
const NOW = new Date(2026, 9, 7, 10, 0);
const at = (ms: number) => {
  const d = new Date(ms);
  return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
};

test('ko: 내일 오후 3시 면접 → 끝나고 20분 뒤 안부', () => {
  const e = extractEvent('나 내일 오후 3시에 면접 있어 ㅠㅠ 떨려', NOW)!;
  assert.equal(e.kind, 'interview');
  assert.equal(at(e.start), '10/8 15:00');
  assert.equal(at(e.followAt), '10/8 16:20');
  assert.ok(e.timeKnown);
});

test('ko: 오전/오후 없이 2시 → 오후로 추정, 날짜 없으면 오늘', () => {
  const e = extractEvent('2시 반에 발표야', NOW)!;
  assert.equal(at(e.start), '10/7 14:30');
  assert.equal(at(e.followAt), '10/7 15:50');
});

test('ko: 지난 시각 + 날짜 없음 → 내일로', () => {
  const e = extractEvent('9시 회의 너무 싫다', NOW)!;
  assert.equal(at(e.start), '10/8 9:00');
});

test('ko: 시각 없이 요일만 → 그날 저녁 18:30 안부', () => {
  const e = extractEvent('금요일에 시험 봐야 돼', NOW)!;
  assert.equal(e.kind, 'exam');
  assert.equal(at(e.followAt), '10/9 18:30');
  assert.equal(e.timeKnown, false);
});

test('ko: 다음주 화요일', () => {
  const e = extractEvent('다음주 화요일 오전 10시에 병원 가', NOW)!;
  assert.equal(at(e.start), '10/13 10:00');
});

test('ko: 10월 20일 발표', () => {
  const e = extractEvent('10월 20일 오후 4시 발표 준비 중', NOW)!;
  assert.equal(at(e.start), '10/20 16:00');
});

test('en / ja', () => {
  const en = extractEvent('I have an interview tomorrow at 3:30 pm', NOW)!;
  assert.equal(at(en.start), '10/8 15:30');
  const ja = extractEvent('明日の午後2時から会議なんだ', NOW)!;
  assert.equal(ja.kind, 'meeting');
  assert.equal(at(ja.start), '10/8 14:00');
  const ja2 = extractEvent('来週月曜日にテストがある', NOW)!;
  assert.equal(at(ja2.followAt), '10/12 18:30');
});

test('ignored: no event word, no time, already happened, past', () => {
  assert.equal(extractEvent('내일 3시에 친구 만나', NOW), null);
  assert.equal(extractEvent('면접 너무 떨려', NOW), null);
  assert.equal(extractEvent('오늘 면접 봤어', NOW), null);
  assert.equal(extractEvent('I bombed my presentation today', NOW), null);
});

test('quiet hours: late end moves follow-up to 8:30 next morning', () => {
  const e = extractEvent('오늘 밤 10시 반에 회의 있어', NOW)!;
  assert.equal(at(e.start), '10/7 22:30');
  assert.equal(at(e.followAt), '10/8 8:30');
});

test('sameEvent', () => {
  const a = extractEvent('내일 오후 3시 면접', NOW)!;
  const b = extractEvent('내일 4시 면접이야', NOW)!;
  const c = extractEvent('내일 4시 회의', NOW)!;
  assert.ok(sameEvent(a, b));
  assert.ok(!sameEvent(a, c));
});
