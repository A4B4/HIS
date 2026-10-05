import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contextCandidates, DEFAULT_PERF, estTokens, freshHistoryTokens, judgeAllowed, planContext, updatePerf } from '../agent/ContextBudget';
import { capSentences, dropUngrounded, finalizeReply } from '../guard';
import { runTurn } from '../agent/ExecutionBottleneck';
import type { Engine } from '../engine';
import type { Msg } from '../logic';
import type { Memory } from '../memory/logic';

const mem = (text: string, i: number): Memory => ({ id: `m${i}`, kind: 'person', key: 'k', text, weight: 3, ts: 0, seen: 0 });

test('perf: EMA learns device speed; slow judge disables LLM judging', () => {
  let p = updatePerf(DEFAULT_PERF, { promptTokens: 200, promptMs: 10_000 }); // 20 tok/s
  assert.equal(p.promptTps, 20);
  p = updatePerf(p, { promptTokens: 200, promptMs: 5_000 }); // 40 tok/s
  assert.ok(Math.abs(p.promptTps - 26) < 1e-9);
  assert.equal(updatePerf(p, { promptTokens: 5, promptMs: 1000 }).promptTps, p.promptTps); // 짧은 샘플 무시
  assert.ok(judgeAllowed(DEFAULT_PERF));
  assert.ok(!judgeAllowed(updatePerf(DEFAULT_PERF, { judgeMs: 25_000 })));
});

test('budget: mandatory always kept; optional filled by priority within measured speed', () => {
  const cands = contextCandidates([mem('팀장이 회의에서 무시함', 0), mem('민지랑 싸워서 연락 안 함', 1)], { kind: 'recent_crisis' }, '[그녀의 말투] 짧게', 'ko');
  const fast = planContext('[태세] 위로', cands, 'ko', { ...DEFAULT_PERF, promptTps: 200 }, 50);
  assert.equal(fast.dropped, 0);
  assert.match(fast.note, /^\[태세\] 위로\n\[네가 기억하는.*\]\n- 팀장이.*\n- 민지랑.*\n\[최근 그녀의 흐름\]/);
  const slow = planContext('[태세] 위로', cands, 'ko', { ...DEFAULT_PERF, promptTps: 20 }, 50); // 100토큰 예산
  assert.ok(slow.dropped > 0 && slow.note.startsWith('[태세] 위로'));
  assert.match(slow.note, /최근 그녀의 흐름/); // 위기 흐름이 가장 먼저 (우선순위 0.5)
  const floor = planContext('[태세] 위로', cands, 'ko', { ...DEFAULT_PERF, promptTps: 5 }, 50); // 최저 예산: 가장 중요한 1~2개
  assert.equal(floor.budget, 60);
  assert.match(floor.note, /최근 그녀의 흐름/);
  assert.equal(estTokens('hello world!', 'en'), 3);
});

test('fresh history = last her turn + his reply + her new turn', () => {
  const h: Msg[] = ['me:옛날', 'bf:응', 'me:어제', 'bf:그랬구나', 'me:오늘', 'me:또'].map((s, i) => {
    const [sender, text] = s.split(':');
    return { id: String(i), sender: sender as Msg['sender'], text, ts: i };
  });
  assert.equal(freshHistoryTokens(h, 'ko'), estTokens('어제\n그랬구나\n오늘\n또', 'ko'));
});

test('guardrail: drop ungrounded hardship assumptions, keep grounded ones; cap to 4 sentences', () => {
  const r = 'That sounds like such a perfect treat after a rough day. What rolls are you getting?';
  assert.equal(dropUngrounded(r, 'Thinking of getting sushi tonight'), 'What rolls are you getting?');
  assert.equal(dropUngrounded(r, 'Long day at work, thinking of sushi'), r);
  assert.equal(dropUngrounded('오늘 힘든 하루였지?', '배고파'), '오늘 힘든 하루였지?'); // 전부 지워지면 원문 유지
  const long = '하나. 둘. 셋. 넷. 다섯?';
  assert.equal(capSentences(long), '하나.\n둘.\n셋.\n다섯?');
  // 위기 답장은 자르지 않고 상담 안내를 붙임
  const c = finalizeReply('다 끝내버리면 편해질까', '하나. 둘. 셋. 넷. 다섯.', 'ko');
  assert.ok(c.includes('넷.') && c.includes('109'));
});

test('runTurn: budget + guardrail applied end to end', async () => {
  const notes: (string | undefined)[] = [];
  const fake: Engine = { reply: async (_h, _l, _t, n) => (notes.push(n), 'That sounds like a perfect treat after a rough day. What rolls?') };
  const h: Msg[] = [{ id: '1', sender: 'me', text: 'Thinking of getting sushi tonight', ts: 0 }];
  const t = await runTurn(fake, h, h[0].text, 'en', 'ENFJ', new Date(), false, contextCandidates([mem('loves salmon nigiri', 0)], null, '', 'en'), { ...DEFAULT_PERF, promptTps: 200 });
  assert.equal(t.text, 'What rolls?');
  assert.match(notes[0]!, /loves salmon nigiri/);
  assert.equal(t.plan.dropped, 0);
});
