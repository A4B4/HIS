import { test } from 'node:test';
import assert from 'node:assert/strict';
import { logTurn, markCheckedIn, moodNote, moodPattern, needsCheckin, type DayLog } from '../mood';
import { daysTogether, milestoneNote, milestoneToday } from '../relationship';

const DAY = 86_400_000;
const NOW = new Date(2026, 9, 7, 20, 0).getTime(); // 수요일
const day = (n: number, heavy: number, total = 4, crisis = false) => {
  let logs: DayLog[] = [];
  for (let i = 0; i < total; i++) logs = logTurn(logs, { need: i < heavy ? 'comfort' : 'playful', risk: crisis && i === 0 ? 'crisis' : 'none' }, NOW - n * DAY);
  return logs[0];
};

test('logTurn counts heavy turns per day', () => {
  let logs = logTurn([], { need: 'comfort', risk: 'none' }, NOW);
  logs = logTurn(logs, { need: 'playful', risk: 'none' }, NOW);
  assert.deepEqual(logs, [{ date: '2026-10-07', total: 2, heavy: 1, crisis: false }]);
});

test('patterns: crisis > streak > brightening > weekday', () => {
  assert.equal(moodPattern([day(2, 1, 1, true)], NOW)?.kind, 'recent_crisis');
  const streak = [day(1, 3), day(2, 4), day(3, 2)];
  assert.equal(moodPattern(streak, NOW)?.kind, 'heavy_streak');
  assert.equal(moodPattern([...streak, day(0, 0, 3)], NOW)?.kind, 'brightening');
  assert.deepEqual(moodPattern([day(7, 3), day(14, 4), day(28, 2)], NOW), { kind: 'weekday', day: 3 });
  assert.equal(moodPattern([day(1, 0), day(2, 0)], NOW), null);
  assert.match(moodNote({ kind: 'weekday', day: 3 }, 'ko'), /^\[최근 그녀의 흐름\] 수요일마다/);
  assert.equal(moodNote(null, 'ko'), '');
});

test('check-in: recent crisis or 2 heavy days, once a day', () => {
  assert.equal(needsCheckin([day(1, 3), day(2, 3)], NOW), true);
  assert.equal(needsCheckin([day(1, 3)], NOW), false);
  assert.equal(needsCheckin([day(3, 1, 1, true)], NOW), true);
  assert.equal(needsCheckin(markCheckedIn([day(1, 3), day(2, 3)], NOW), NOW), false);
});

test('milestones: Korean day count + yearly date', () => {
  const since = new Date(2026, 0, 1, 23, 0).getTime();
  assert.equal(daysTogether(since, new Date(2026, 0, 1, 23, 30).getTime()), 1);
  assert.deepEqual(milestoneToday(since, new Date(2026, 3, 10, 9).getTime()), { days: 100 }); // 1/1 = 1일째 → 4/10 = 100일째
  assert.deepEqual(milestoneToday(since, new Date(2027, 0, 1, 9).getTime()), { years: 1 });
  assert.equal(milestoneToday(since, new Date(2026, 3, 11, 9).getTime()), null);
  assert.match(milestoneNote({ days: 100 }, 'ko'), /100일 되는 날/);
  assert.match(milestoneNote({ years: 2 }, 'ja'), /2周年/);
});
