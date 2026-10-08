import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contextCandidates, DEFAULT_PERF, estTokens, freshHistoryTokens, judgeAllowed, planContext, updatePerf } from '../agent/ContextBudget';
import { capSentences, dropUngrounded, finalizeReply } from '../guard';
import { runTurn } from '../agent/ExecutionBottleneck';
import { sense, withInertia } from '../agent/MomentumSensor';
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

test('topic flow (real test chat 2026-10-05): invite → dig, two short acks → waning', async () => {
  const { topicFlow } = await import('../agent/TopicTracker');
  const { regulate } = await import('../agent/CognitiveRegulator');
  const { sense } = await import('../agent/MomentumSensor');
  const h = (texts: [string, string][]): Msg[] => texts.map(([s, text], i) => ({ id: String(i), sender: s as Msg['sender'], text, ts: i }));
  const invite = '컨디션 양호하비, 내가 무슨 운동했는지 궁금하니?';
  const f = topicFlow(h([['me', '오늘 운동하고 왔어'], ['bf', '멋있다'], ['me', invite]]), invite);
  assert.deepEqual(f, { invite: true, waning: false, anchor: '오늘 운동하고 왔어', asked: false, question: true, closing: false });
  assert.ok(regulate(sense(invite), 'ko', f).directives.includes('dig'));
  const w = topicFlow(h([['me', '응'], ['bf', '그랬구나'], ['me', 'ㅇㅇ']]), 'ㅇㅇ');
  assert.equal(w.waning, true);
  const r = regulate(sense('ㅇㅇ'), 'ko', w);
  assert.ok(r.directives.includes('waning') && !r.directives.includes('dig'));
  assert.deepEqual(regulate(sense('요즘 그냥 사라지고 싶어'), 'ko', f).directives, []); // 위기엔 지침 없음
});

test('repeat guard + bubbles split only at sentence/comma', async () => {
  const { dropRepeats } = await import('../guard');
  assert.equal(dropRepeats('응응 듣고 있어!\n오늘 뭐 했어?', ['응응 듣고 있어!', '더 얘기해줘.']), '오늘 뭐 했어?');
  assert.equal(dropRepeats('더 얘기해줘.', ['더 얘기해줘.']), '더 얘기해줘.'); // 전부 겹치면 원문
  const { splitIntoBubbles } = await import('../logic');
  assert.deepEqual(splitIntoBubbles('나도 가끔 너무 무리하는 건 아닌가 싶을 때가 있는데 너처럼 꾸준히 하는 거 보면 나도 자극받는다.'), [
    '나도 가끔 너무 무리하는 건 아닌가 싶을 때가 있는데 너처럼 꾸준히 하는 거 보면 나도 자극받는다', // 끝 마침표는 뗌 (카톡 말투)
  ]);
});

test('real chat fixes (diag 2026-10-05): unanswered text, busy excuses, few-shot echoes, lone 응', async () => {
  const { unansweredText } = await import('../logic');
  const { dropBusyExcuses, stripOpener } = await import('../guard');
  const { dropShotEchoes } = await import('../memory/reflect');
  const list: Msg[] = [
    { id: 'a', sender: 'me', text: '오', ts: 1 },
    { id: 'b', sender: 'me', text: '나 오늘 턱걸이 엄청 했지', ts: 2 },
    { id: 'c', sender: 'bf', text: '응.', ts: 3 },
    { id: 'd', sender: 'me', text: '그나저나 점심은 뭐 먹을거니?', ts: 4 },
    { id: 'e', sender: 'bf', text: '그렇구나.', ts: 5 }, // 그녀 메시지 뒤에 늦게 도착한 말풍선
  ];
  assert.equal(unansweredText(list, 'b'), '그나저나 점심은 뭐 먹을거니?');
  assert.equal(unansweredText(list), '오\n나 오늘 턱걸이 엄청 했지\n그나저나 점심은 뭐 먹을거니?');
  assert.equal(dropBusyExcuses('포기하고 싶을 만큼 힘들었구나.\n난 요즘 바빠서 운동은 못 했어.\n가장 힘든 순간은 언제였어?'), '포기하고 싶을 만큼 힘들었구나.\n가장 힘든 순간은 언제였어?');
  assert.equal(dropBusyExcuses('너 요즘 바쁘지?'), '너 요즘 바쁘지?');
  assert.equal(stripOpener('응. 그냥 너랑 얘기하는 게 좋아'), '그냥 너랑 얘기하는 게 좋아');
  const ex = dropShotEchoes({ memories: [{ kind: 'thread', key: '발표', text: '발표 완전 망쳤어', weight: 3 }, { kind: 'like', key: '턱걸이', text: '턱걸이로 등 운동하는 걸 좋아함', weight: 2 }], resolved: [] }, 'ko');
  assert.deepEqual(ex.memories.map((m) => m.key), ['턱걸이']);
});

test('diag2 fixes: thought channel cleanup, terse reply stops questioning', async () => {
  const { cleanModelText } = await import('../guard');
  assert.equal(cleanModelText('<|channel>thought\nThe user said...<channel|>{"need":"playful","about_him":false}'), '{"need":"playful","about_him":false}');
  assert.equal(cleanModelText("<|channel>thought\nThe user's last message was"), ''); // 생각만 하다 잘림 → 다시 시도
  assert.equal(cleanModelText('<think>x</think>개운하다니 다행이다.'), '개운하다니 다행이다.');
  const { topicFlow } = await import('../agent/TopicTracker');
  const h: Msg[] = [
    { id: '1', sender: 'me', text: '식빵 먹었어, 요 앞에 맛난 빵집이 있더라구', ts: 1 },
    { id: '2', sender: 'bf', text: '그 빵집에서 혹시 다른 것도 눈에 들어온 거 없어?', ts: 2 },
    { id: '3', sender: 'me', text: '없는거같아', ts: 3 },
  ];
  assert.equal(topicFlow(h, '없는거같아').waning, true);
  assert.equal(topicFlow(h, '아 턱걸이하고 오니 노곤하넹 낮잠이나 잘까').waning, false);
});

test('streaming: first sentence detection, guardrails, remainder', async () => {
  const { firstSentence, sentenceOk, withoutLead } = await import('../guard');
  assert.equal(firstSentence('개운하다니 다행이'), null); // 아직 미완성
  assert.equal(firstSentence('개운하다니 다행이다. 운동'), '개운하다니 다행이다.');
  assert.equal(firstSentence('응. 오늘 진짜 고생했어! 그래서'), '오늘 진짜 고생했어!'); // 첫머리 '응.' 제거 후
  assert.equal(firstSentence('<|channel>thought ...'), null);
  assert.equal(firstSentence('와!! 대'), null); // 너무 짧음
  assert.equal(sentenceOk('난 요즘 바빠서 못 했어.', '', []), false);
  assert.equal(sentenceOk('오늘 진짜 고생했어!', '', ['오늘 진짜 고생했어!']), false);
  assert.equal(sentenceOk('식빵 맛있었겠다!', '식빵 먹었어', []), true);
  assert.equal(withoutLead('개운하다니 다행이다. 낮잠 잘 거야?', '개운하다니 다행이다.'), '낮잠 잘 거야?');
  assert.equal(withoutLead('전혀 다른 답장이야.', '개운하다니 다행이다.'), '전혀 다른 답장이야.');
});

test('runTurn streams the first sentence once and returns it', async () => {
  const sent: string[] = [];
  const fake: Engine = {
    reply: async (_h, _l, _t, _n, onText) => {
      const full = '빵 맛있었구나! 어떤 종류 먹었어?';
      for (let i = 1; i <= full.length; i++) onText?.(full.slice(0, i));
      return full;
    },
  };
  const h: Msg[] = [{ id: '1', sender: 'me', text: '이미 빵 먹었지', ts: 0 }];
  const t = await runTurn(fake, h, h[0].text, 'ko', 'ENFJ', new Date(), false, [], DEFAULT_PERF, (s) => sent.push(s));
  assert.deepEqual(sent, ['빵 맛있었구나!']);
  assert.equal(t.streamed, '빵 맛있었구나!');
});

test('garbled output detection (real GPU+Q4_K_M output 2026-10-05)', async () => {
  const { looksGarbled } = await import('../guard');
  assert.equal(looksGarbled('🌛 แล้วระそれでそれでดีทุก狀何Saldoization gustaría che furnishings擴之类的 కూడా 오늘은 那麼非常に', 'ko'), true);
  assert.equal(looksGarbled('⛎ beiden apenas যথাযথ معمولی之时 diverses很多 indisc หลาย 이런幾乎又', 'ko'), true);
  assert.equal(looksGarbled('개운하다니 다행이다 ㅎㅎ 낮잠 잘 자 😊', 'ko'), false);
  assert.equal(looksGarbled('오늘 BTS 노래 들었어? iPhone 새로 샀다며!', 'ko'), false);
  assert.equal(looksGarbled('今日はほんとにお疲れさま。ゆっくり休んでね', 'ja'), false);
  assert.equal(looksGarbled("You did so well today. Let's rest, okay?", 'en'), false);
  assert.equal(looksGarbled('今日は 오늘 那麼 非常に 何', 'ko'), true); // 한국어 답장에 한자·가나 범벅
  // 한글만으로 무너진 출력 (진단 1006-1725, CPU)
  assert.equal(looksGarbled('베입아, 쪼고상한해자이다 혹할살살세살살살기로상니자물으고지다녀고자녀이녀이녀고녀녀고니녀다녀이다', 'ko'), true);
  assert.equal(looksGarbled('혹로사금사하살살하다 아니ᄒ으서라위세시다하다', 'ko'), true);
  assert.equal(looksGarbled('아진짜너무피곤해서오늘은일찍자고싶다 ㅠㅠ', 'ko'), false); // 그녀의 붙여 쓴 말은 정상
});

test('off-persona (assistant mode) detection — real broken-KV output 2026-10-05 diag 4', async () => {
  const { offPersona, cleanModelText, firstSentence, sentenceOk } = await import('../guard');
  assert.equal(offPersona('제가 이해한 바는, 사용자가 특정 주제나 상황에 대해 깊이 있는 대화나 분석을 원하고 있다는 것입니다.'), true);
  assert.equal(offPersona('그냥 그래.\n[이어가기] 그녀가 방금 한 말의 구체적인 부분 하나를 집어 궁금해'), true); // 지침 누출
  assert.equal(offPersona('As an AI, I understand the user wants comfort.'), true);
  assert.equal(offPersona('알았어. 속도 늦추고, 자연스럽게.'), false);
  assert.equal(offPersona('오늘 [BTS] 노래 들었어?'), false); // 줄 중간 괄호는 정상
  assert.equal(offPersona('ゆっくり話そうね。今日はどうだった？'), false);
  assert.equal(cleanModelText('**아, 정말 미안!** 천천히 얘기하자'), '아, 정말 미안! 천천히 얘기하자');
  assert.equal(firstSentence('**아, 정말 미안! 그'), '아, 정말 미안!');
  assert.equal(sentenceOk('사용자의 의도를 요약하면 다음과 같아.', '', []), false);
});

test('"남자친구" (him) is not another man → no jealousy', () => {
  assert.ok(!sense('당신의 역할은 유저에게 공감할 수 있는 가상의 남자친구가 되는 것').intents.includes('jealousy'));
  assert.ok(sense('오늘 남자 동기가 커피 사줬어').intents.includes('jealousy'));
});

test('emotional inertia: short acks after heavy talk keep the heavy need', () => {
  const now = 1_000_000_000;
  const heavy = [{ text: '오늘 팀장한테 깨져서 너무 속상해', ts: now - 2 * 60_000 }];
  const run = (t: string, earlier = heavy) => withInertia(sense(t), t, earlier, now);
  assert.equal(run('응').need, 'comfort'); // 단답(서운함 해석) 대신 위로 유지
  assert.equal(run('응').source, 'inertia');
  assert.equal(run('그렇지 뭐').need, 'comfort');
  assert.equal(run('그렇구나').need, 'comfort');
  assert.equal(run('응', [{ text: '응', ts: now - 60_000 }, ...heavy]).need, 'comfort'); // 맞장구는 건너뛰고 더 앞을 봄
  assert.notEqual(run('응', [{ text: heavy[0].text, ts: now - 30 * 60_000 }]).source, 'inertia'); // 오래전이면 X
  assert.notEqual(run('점심 뭐 먹지').source, 'inertia'); // 질문 = 새 화제
  assert.notEqual(run('고마워 ㅎㅎ').source, 'inertia'); // 밝아짐
  assert.notEqual(run('됐어').source, 'inertia'); // 진짜 서운함 신호는 그대로
  assert.notEqual(run('응', [{ text: '오늘 친구랑 카페 갔다가 새로 생긴 빵집도 가봤어', ts: now - 60_000 }, ...heavy]).source, 'inertia'); // 그 사이 다른 화제
  assert.equal(run('응', [{ text: '진짜 죽고 싶어', ts: now - 60_000 }]).need, 'crisis');
});

test('diag 5: question cadence, self-blame words, invented witness, name cadence', async () => {
  const { dropRepeatProbe, dropInvented } = await import('../guard');
  const { regulate } = await import('../agent/CognitiveRegulator');
  const { topicFlow } = await import('../agent/TopicTracker');
  const { callNameLine, setHerName } = await import('../persona');
  // 실제 대화: 캐묻는 질문 연발 → 이미 물었으면 끝 질문 제거
  const recent = ['그 간사하다는 느낌, 어떤 순간에 제일 강하게 들었어?'];
  assert.equal(dropRepeatProbe('자긍심에 스크래치가 났다는 말이 와닿는다.\n혹시 어떤 상황에서 그런 생각이 제일 많이 들었어?', recent), '자긍심에 스크래치가 났다는 말이 와닿는다.');
  assert.equal(dropRepeatProbe('그랬구나.\n어떤 상황이었어?', ['맛있었겠다!']), '그랬구나.\n어떤 상황이었어?'); // 처음 묻는 건 그대로
  assert.equal(dropInvented('진짜 대단하다.\n네가 그동안 얼마나 치밀하게 준비했는지 내가 다 지켜봤어.\n시험 언제야?'), '진짜 대단하다.\n시험 언제야?');
  // 자책 표현 → 안심 (실제 문장)
  for (const t of ['나 바보같지,,실패했음 왜 실패했는지 분석하고 제대로 임했어야했는데', '잃으니까 아 난 못해. 난 바보라는 생각이 계속 들더라ㅜ', '스스로네게 실망을 많이 했었어', '자긍심에 스크래치랄까'])
    assert.equal(sense(t).need, 'reassurance', t);
  assert.equal(sense('마음이 늘 불편했었지').need, 'comfort');
  assert.notEqual(sense('승진시험 칠 예정이야').need, 'celebrate'); // 앞으로 볼 시험 ≠ 좋은 소식
  assert.equal(sense('나 승진했어!!').need, 'celebrate');
  // 직전에 물었으면 이번엔 들어 주기, "궁금해?"면 묻기
  const h: Msg[] = [{ id: '1', sender: 'me', text: '주식 얘기', ts: 0 }, { id: '2', sender: 'bf', text: '요즘 눈여겨보는 종목 있어?', ts: 1 }, { id: '3', sender: 'me', text: '삼성전자 보고 있어', ts: 2 }];
  assert.ok(regulate(sense('삼성전자 보고 있어'), 'ko', topicFlow(h, '삼성전자 보고 있어')).directives.includes('listen'));
  assert.ok(regulate(sense('뭐 샀는지 궁금해?'), 'ko', topicFlow(h, '뭐 샀는지 궁금해?')).directives.includes('dig'));
  // 이름: 최근 6개 말풍선에 없으면 부르기
  setHerName('지은');
  assert.match(callNameLine('ko', ['오늘 어땠어?']), /"지은아"/);
  assert.equal(callNameLine('ko', ['지은아 고생했어']), '');
  setHerName('');
  assert.equal(callNameLine('ko', []), '');
});

test('carry: topic shift right after heavy talk checks in once; unasked advice dropped in heavy talk', async () => {
  const { dropAdvice } = await import('../guard');
  const { regulate } = await import('../agent/CognitiveRegulator');
  const now = 1_000_000_000;
  const heavy = [{ text: '오늘 회사에서 너무 짜증났어', ts: now - 60_000 }];
  const shift = withInertia(sense('근데 날씨는 좋네'), '근데 날씨는 좋네', heavy, now);
  assert.equal(shift.need, 'comfort');
  assert.equal(shift.carry, '오늘 회사에서 너무 짜증났어');
  const plan = regulate(shift, 'ko');
  assert.ok(plan.directives.includes('carry') && !plan.directives.includes('listen'));
  assert.match(plan.note, /"오늘 회사에서 너무 짜증났어"/);
  assert.equal(withInertia(sense('근데 날씨는 좋네'), '근데 날씨는 좋네', [{ text: '응', ts: now - 30_000 }, ...heavy], now).carry, undefined); // 한 번만
  assert.equal(withInertia(sense('응'), '응', heavy, now).carry, undefined); // 맞장구는 위로 이어가기(listen)
  assert.equal(withInertia(sense('고마워 ㅎㅎ'), '고마워 ㅎㅎ', heavy, now).source, 'rules'); // 밝아짐 = 넘어감
  // 조언: 묻지 않았으면 빼고, 물었으면 그대로 (실제 문장)
  const r = '늘 불안한 상태로 지내는 거 정말 지치지.\n그럼 지금 당장, 딱 한 가지만이라도 기분 전환할 수 있는 거 없을까?';
  assert.equal(dropAdvice(r, '편한적없구'), '늘 불안한 상태로 지내는 거 정말 지치지.');
  assert.equal(dropAdvice(r, '뭐가 있을까?'), r);
});

test('diag 6: emoji-only bubble joins the previous one; question detection ignores trailing emoji', async () => {
  const { splitIntoBubbles, endsWithQuestion } = await import('../logic');
  const { topicFlow } = await import('../agent/TopicTracker');
  const { dropRepeatProbe, dropRepeats } = await import('../guard');
  assert.deepEqual(splitIntoBubbles('턱걸이!\n힘든 운동인데 멋지다 💪\n혹시 턱걸이 할 때 제일 중요하게 생각하는 거 있어?\n😊'), ['턱걸이!', '힘든 운동인데 멋지다 💪', '혹시 턱걸이 할 때 제일 중요하게 생각하는 거 있어? 😊']);
  assert.equal(endsWithQuestion('혹시 제일 좋아하는 달리기 코스 같은 거 있어? 😊'), true);
  assert.equal(endsWithQuestion('올림픽공원 좋지 ㅎㅎ'), false);
  // 예전 대화처럼 이모지가 따로 저장돼 있어도 '직전에 물었음'으로 봄 → 이번엔 listen
  const h: Msg[] = [
    { id: '1', sender: 'bf', text: '혹시 제일 좋아하는 달리기 코스 같은 거 있어?', ts: 1 },
    { id: '2', sender: 'bf', text: '😊', ts: 2 },
    { id: '3', sender: 'me', text: '올림픽 내부 코스', ts: 3 },
  ];
  assert.equal(topicFlow(h, '올림픽 내부 코스').asked, true);
  assert.equal(dropRepeatProbe('러너들 멋지다\n그 사람들 중에 제일 인상 깊었던 러너는 어떤 스타일이었어?\n✨', ['그 많은 사람들 중에 자기 눈에 특별히 신경 쓰이는 사람은 있어?', '혹시 어떤 순간에 제일 좋았어?']), '러너들 멋지다\n✨');
  // 그녀 말 그대로 따라 하기 제거 (실제: "달리고있음 / 아무 생각이 나지않아")
  assert.equal(dropRepeats('자기야, 지금 달리고 있는 중\n아무 생각이 나지 않아\n달릴 땐 머리가 비워지지 ㅎㅎ', ['달리고있음', '아무 생각이 나지않아']), '자기야, 지금 달리고 있는 중\n달릴 땐 머리가 비워지지 ㅎㅎ');
});

test('diag 7: wind-down → goodnight without questions; her question → answer first; aches are heavy; chat feedback not remembered', async () => {
  const { topicFlow } = await import('../agent/TopicTracker');
  const { regulate } = await import('../agent/CognitiveRegulator');
  const { dropQuestions } = await import('../guard');
  const { isChatMeta, dropChatMeta } = await import('../memory/reflect');
  const h = (t: string): Msg[] => [{ id: '1', sender: 'bf', text: '그렇구나 😊', ts: 1 }, { id: '2', sender: 'me', text: t, ts: 2 }];
  const plan = (t: string) => regulate(sense(t), 'ko', topicFlow(h(t), t)).directives;
  for (const t of ['으어 졸리네', '자게 냅두라', '디비자라', '나 이제 잘게~', 'ok good night'])
    assert.ok(plan(t).includes('goodnight'), t);
  for (const t of ['캐치캐치를 알아?', '니가 함 말해볼래', '너는 보통 기분 안 좋을 때 뭐하니'])
    assert.ok(plan(t).includes('answer'), t);
  assert.ok(!plan('아니').includes('answer')); // "아니"(부정)는 질문 아님
  assert.equal(dropQuestions('알겠어 😌\n혹시 오늘 하루 중에 제일 기억에 남는 건 뭐야? 😊'), '알겠어 😌');
  assert.equal(dropQuestions('뭐 해?'), '뭐 해?'); // 다 지우면 빈 답 → 그대로
  assert.equal(sense('아 배가 아프네').need, 'comfort');
  assert.equal(sense('눈에 다래끼가 나서리').need, 'comfort');
  assert.ok(isChatMeta({ key: '대화 속도', text: '자연스럽게 나타나도록 해' }));
  assert.ok(!isChatMeta({ key: '승진시험', text: '승진시험 칠 예정이야' }));
  assert.deepEqual(dropChatMeta({ memories: [{ kind: 'relationship', key: '대화 속도', text: '자연스럽게 나타나도록 해', weight: 2 }, { kind: 'person', key: '최예나', text: '최예나 캐치캐치 노래들으면서', weight: 1 }], resolved: [] }).memories.map((m) => m.key), ['최예나']);
});

test('v10 self-judgment: model writes PLAN first, code reads it, enforces it, and hides it', async () => {
  const { readPlan } = await import('../agent/ExecutionBottleneck');
  const { systemPrompt } = await import('../persona');
  assert.match(systemPrompt('ko', 'ENFJ', '하준'), /\[욕구별 대응법\][\s\S]*- comfort: \[욕구: 위로받고 싶음\]/); // 대응표는 system(캐시)
  assert.equal(readPlan('PL'), null); // 판단 줄을 쓰는 중
  assert.deepEqual(readPlan('PLAN: need=comfort move=listen\n그랬구나 ㅠㅠ'), { need: 'comfort', move: 'listen', body: '그랬구나 ㅠㅠ' });
  assert.deepEqual(readPlan('그냥 답장', true), { body: '그냥 답장' }); // 형식 안 지킴 → 규칙 기본값
  const run = async (out: string, text: string, history: Msg[] = []) => {
    const sent: string[] = [];
    const fake: Engine = { reply: async (_h, _l, _t, _n, onText) => { for (let i = 1; i <= out.length; i++) onText?.(out.slice(0, i)); return out; } };
    const h: Msg[] = [...history, { id: 'u', sender: 'me', text, ts: 9 }];
    const t = await runTurn(fake, h, text, 'ko', 'ENFJ', new Date('2026-10-07T19:00:00'), false, [], DEFAULT_PERF, (s) => sent.push(s));
    return { t, sent };
  };
  // 규칙은 '일상'으로 보지만 모델이 안심 필요로 판단 → 모델 판단 채택, 들어 주기라 질문은 코드로 삭제, PLAN 줄은 안 보임
  const a = await run('PLAN: need=reassurance move=listen\n그렇게 생각했다니 마음이 쓰인다 🥺\n어떤 상황에서 그랬어?', '요즘 내가 좀 별로인 것 같아');
  assert.equal(a.t.strategy.stance, 'reassurance');
  assert.equal(a.t.momentum.source, 'self');
  assert.equal(a.t.strategy.move, 'listen');
  assert.doesNotMatch(a.t.text, /PLAN|\?/);
  assert.deepEqual(a.sent, ['그렇게 생각했다니 마음이 쓰인다 🥺']);
  // 자러 간다는데 모델이 'ask'를 골라도 마무리로 고정
  const b = await run('PLAN: need=connect move=ask\n잘 자 자기야 😴\n내일 뭐 할 거야?', '나 이제 잘게');
  assert.equal(b.t.strategy.move, 'wrapup');
  assert.doesNotMatch(b.t.text, /\?/);
  // 위기는 모델 판단과 무관하게 규칙 고정 (안전)
  const c = await run('PLAN: need=playful move=ask\n무슨 일 있었어?', '다 끝내버리면 편해질까');
  assert.equal(c.t.strategy.stance, 'crisis');
  // 직전에 남친이 물었으면 모델이 또 물으려 해도 이번엔 들어 주기
  const d = await run('PLAN: need=connect move=ask\n오 좋다 ㅎㅎ\n어디로 갔어?', '산책 다녀왔어', [{ id: 'b', sender: 'bf', text: '오늘 뭐 했어?', ts: 1 }]);
  assert.equal(d.t.strategy.move, 'listen');
  assert.equal(d.t.text, '오 좋다 ㅎㅎ');
  // 가벼운 일상 + 직전에 안 물었으면 '들어 주기'여도 질문 허용 (수동적인 대화 방지)
  const e = await run('PLAN: need=connect move=listen\n산책 좋다 ㅎㅎ\n어디로 갔어?', '산책 다녀왔어');
  assert.match(e.t.text, /어디로 갔어\?/);
  // 규칙이 확실하면(자책) 모델이 다르게 봐도 규칙 욕구
  const f = await run('PLAN: need=comfort move=listen\n그렇게 생각하지 마 🥺', '다 내 탓이야 내가 다 망쳤어');
  assert.equal(f.t.strategy.stance, 'reassurance');
  assert.notEqual(f.t.momentum.source, 'self');
});

test('diag 8: her question forces answer (no dodging), stock comfort not repeated, long gap noticed', async () => {
  const { dropStockRepeats } = await import('../guard');
  const { topicFlow } = await import('../agent/TopicTracker');
  const notes: string[] = [];
  const run = async (out: string, text: string, history: Msg[] = []) => {
    const fake: Engine = { reply: async (_h, _l, _t, note) => (notes.push(note ?? ''), out) };
    const h: Msg[] = [...history, { id: 'u', sender: 'me', text, ts: history.length ? history[history.length - 1].ts + 60_000 : 9 }];
    return runTurn(fake, h, text, 'ko', 'ENFJ', new Date('2026-10-07T19:00:00'), false, [], DEFAULT_PERF);
  };
  // 실제 회피: "난 어떤 사람 같니?" → 모델이 ask를 골라 되물음 → answer로 고정, 첫 문장이 질문이면 질문 빼고 답만
  const a = await run('PLAN: need=connect move=ask\n지금은 네 마음이 어떤지 궁금해 🤔 혹시 그 나무 보면서 무슨 생각 들었어?\n넌 작은 것도 섬세하게 보는 사람 같아 🥰', '난 어떤 사람 같니?');
  assert.equal(a.strategy.move, 'answer');
  assert.equal(a.text, '넌 작은 것도 섬세하게 보는 사람 같아 🥰');
  for (const t of ['남치니는 뭐할거닝', '와 그라노', '왜 답변 회피하시남']) assert.equal(topicFlow([{ id: '1', sender: 'me', text: t, ts: 1 }], t).question, true, t);
  // 상투 위로 반복: 직전에 "푹 쉬어"를 했으면 또 하지 않음
  assert.equal(dropStockRepeats('따갑다니 얼마나 힘들까 ㅠㅠ\n푹 쉬는 게 제일 중요해 🥰', ['다래끼라니 불편하겠다', '무리하지 말고 푹 쉬어 😊']), '따갑다니 얼마나 힘들까 ㅠㅠ');
  assert.equal(dropStockRepeats('푹 쉬어 😊', []), '푹 쉬어 😊');
  // 3시간+ 공백이면 옛 화제를 잇지 말라는 단서
  await run('PLAN: need=connect move=answer\n응 일어났어 ㅎㅎ', '일어났니', [{ id: 'b', sender: 'bf', text: '찜질하고 푹 자', ts: 0 }, { id: 'c', sender: 'me', text: '잘게', ts: 1000 }]);
  assert.doesNotMatch(notes.at(-1)!, /hours passed/);
  const late: Msg[] = [{ id: 'b', sender: 'bf', text: '찜질하고 푹 자', ts: 0 }];
  const fake: Engine = { reply: async (_h, _l, _t, note) => (notes.push(note ?? ''), 'PLAN: need=connect move=answer\n응 잘 잤어 ㅎㅎ') };
  await runTurn(fake, [...late, { id: 'u', sender: 'me', text: '일어났니', ts: 9 * 3_600_000 }], '일어났니', 'ko', 'ENFJ', new Date('2026-10-07T07:24:00'), false, [], DEFAULT_PERF);
  assert.match(notes.at(-1)!, /9 hours passed/);
});

test('self-correction memory: her complaints become hints and stricter question rhythm', async () => {
  const { learn, lessonHints, strictQuestions } = await import('../lessons');
  const now = 1_000_000_000_000;
  let l = learn({}, '동문서답하나?', now);
  l = learn(l, '왜 답변 회피하시남', now);
  l = learn(l, '잔다는데 무슨 기억타령이노', now);
  l = learn(l, '질문이 여러개 쏟아지다보니', now + 1);
  assert.deepEqual(Object.keys(l).sort(), ['dodge', 'offtopic', 'questions']);
  assert.equal(l.questions!.n, 2);
  assert.equal(learn(l, '오늘 날씨 좋다', now), l); // 불만이 아니면 그대로(같은 객체)
  const hints = lessonHints(l, now + 2);
  assert.match(hints[0], /\(2x\): ask fewer questions/);
  assert.equal(hints.length, 3);
  assert.equal(strictQuestions(l, now + 2), true);
  assert.deepEqual(lessonHints(l, now + 31 * 86_400_000), []); // 30일 지나면 잊음
  // runTurn: 단서로 들어가고, 최근에 물었으면 질문 박자 엄격
  const notes: string[] = [];
  const fake: Engine = { reply: async (_h, _l, _t, note) => (notes.push(note ?? ''), 'PLAN: need=connect move=ask\n산책 좋다 ㅎㅎ\n어디까지 갔어?') };
  const h: Msg[] = [{ id: 'a', sender: 'bf', text: '오늘 뭐 했어?', ts: 1 }, { id: 'b', sender: 'me', text: '응 별거 없어', ts: 2 }, { id: 'c', sender: 'bf', text: '그렇구나 ㅎㅎ', ts: 3 }, { id: 'u', sender: 'me', text: '산책 다녀왔어', ts: 4 }];
  const t = await runTurn(fake, h, '산책 다녀왔어', 'ko', 'ENFJ', new Date(now), false, [], DEFAULT_PERF, undefined, l);
  assert.match(notes.at(-1)!, /she complained before/);
  assert.equal(t.strategy.move, 'listen');
  assert.equal(t.text, '산책 좋다 ㅎㅎ');
});

test('about her: "난 어떤 사람 같니?" recalls what he knows even without shared words, always in the note', async () => {
  const { ABOUT_HER, recallAboutHer, recallMemories, emptyStore } = await import('../memory/logic');
  const now = 1_000_000_000_000;
  const store = { ...emptyStore(), items: [
    { id: '1', kind: 'thread' as const, key: '다래끼', text: '다래끼 초기라네', weight: 2, ts: now, seen: now, open: true },
    { id: '2', kind: 'like' as const, key: '턱걸이', text: '턱걸이를 좋아함', weight: 3, ts: now, seen: now },
    { id: '3', kind: 'thread' as const, key: '이사', text: '이사 끝남', weight: 3, ts: now, seen: now, open: false },
  ] };
  for (const t of ['난 어떤 사람 같니?', '나에 대해 뭘 알아?', '기억나?', 'what do you know about me']) assert.ok(ABOUT_HER.test(t), t);
  assert.ok(!ABOUT_HER.test('오늘 날씨 좋다'));
  assert.deepEqual(recallMemories(store, '난 어떤 사람 같니?', now), []); // 단어가 안 겹쳐 기존 방식으론 0개
  assert.deepEqual(recallAboutHer(store, now).map((m) => m.key), ['턱걸이', '다래끼']); // 끝난 일 제외, 중요한 것부터
  const notes: string[] = [];
  const fake: Engine = { reply: async (_h, _l, _t, note) => (notes.push(note ?? ''), 'PLAN: need=connect move=answer\n넌 꾸준한 사람이야 🥰') };
  const { contextCandidates } = await import('../agent/ContextBudget');
  const cands = contextCandidates(recallAboutHer(store, now), null, '', 'ko');
  await runTurn(fake, [{ id: 'u', sender: 'me', text: '난 어떤 사람 같니?', ts: 1 }], '난 어떤 사람 같니?', 'ko', 'ENFJ', new Date(now), false, cands, { ...DEFAULT_PERF, promptTps: 1 });
  assert.match(notes.at(-1)!, /턱걸이를 좋아함[\s\S]*다래끼 초기라네|다래끼 초기라네[\s\S]*턱걸이를 좋아함/); // 예산이 아주 작아도 들어감
});

test('calendar: month grid, day info from all sources, agenda line for the AI, manual events get a follow-up', async () => {
  const { monthGrid, dayInfo, agendaLine } = await import('../calendar');
  const { manualEvent } = await import('../schedule');
  const g = monthGrid(2026, 9); // 2026년 10월: 1일 = 목요일
  assert.equal(g.length % 7, 0);
  assert.equal(g.indexOf('2026-10-01'), 4);
  assert.equal(g.filter(Boolean).length, 31);
  const now = new Date('2026-10-06T09:00:00').getTime();
  const ev = manualEvent(new Date(2026, 9, 7), { h: 15, m: 0 }, '📌치과', new Date(now))!;
  assert.equal(ev.kind, 'custom');
  assert.equal(new Date(ev.followAt).getHours(), 16); // 15시 시작 → 1시간 뒤 끝 + 20분 안부
  assert.equal(manualEvent(new Date(2026, 9, 1), null, '지난 일', new Date(now)), null); // 지난 날은 안부 없음
  const data = {
    notes: [{ id: 'n', date: '2026-10-07', time: '15:00', title: '치과', emoji: '🏥' }],
    followups: [
      { id: 'a', delivered: false, event: { kind: 'exam' as const, start: new Date('2026-10-06T14:00:00').getTime(), end: 0, followAt: 0, timeKnown: true, source: '오늘 2시 시험' } },
      { id: 'c', delivered: false, event: { ...ev } }, // 직접 넣은 것의 안부 예약 — 목록엔 메모로만
    ],
    memories: [{ id: 'm', kind: 'thread' as const, key: '다래끼', text: '다래끼 초기라네', weight: 2, ts: now, seen: now, open: true }],
    mood: [{ date: '2026-10-06', total: 4, heavy: 3, crisis: false }],
    since: new Date('2026-06-29T10:00:00').getTime(),
  };
  const d = dayInfo('2026-10-06', data);
  assert.equal(d.events.length, 1);
  assert.equal(d.memories[0].key, '다래끼');
  assert.equal(d.mood!.heavy, 3);
  assert.deepEqual(d.milestone, { days: 100 }); // 6/29 시작 → 10/6 = 100일 (한국식 1일째부터)
  assert.equal(dayInfo('2026-10-05', data).milestone, null); // 기념일이 아닌 날
  assert.equal(dayInfo('2026-10-07', data).events.length, 0); // custom 안부 예약은 메모와 중복 표시 안 함
  const line = agendaLine(data, now, 'ko', (f) => (f.event.kind === 'exam' ? '시험' : f.event.source));
  assert.equal(line, '[그녀의 일정 — 캘린더] 오늘 14:00 시험 · 내일 15:00 🏥치과');
  assert.equal(agendaLine({ ...data, notes: [], followups: [] }, now, 'ko', () => ''), '');
});

test('diag 1008-1222: her critique of HIM is not her distress; stock/leaving/trivial filters', async () => {
  for (const s of ['정신차려', '너가 정신 못 차린다는 소리여', '화이팅 3번 했다', '너가\n문제라는거다', '아직 시작도 안되었는데 무슨 마무리', '운동한댔자너 ㅋㅋ']) {
    const m = sense(s);
    assert.ok(m.intents.includes('critique'), s);
    assert.equal(m.need, 'attention', s); // 규칙 확정 → 모델이 '위로'를 못 고름
  }
  for (const s of ['오늘 정신없었어', '노트북이 계속 버벅여', '친구가 엉뚱한 소리 해서 웃겼어']) assert.ok(!sense(s).intents.includes('critique'), s);
  const { sentenceOk, dropStockRepeats } = await import('../guard');
  const recent = ['일해야 하는구나 ㅠㅠ 그래도 조금만 더 힘내자! 💪', '운동 중이구나!', '오늘도 화이팅하자'];
  assert.equal(sentenceOk('고마워 ㅎㅎ 베입이도 힘내자!', '', recent), false); // 먼저 보내는 첫 문장도 상투 반복 검사
  assert.ok(!dropStockRepeats('아..\n베입이도 오늘 하루 파이팅 하자! 🤗', recent).includes('파이팅')); // 파이팅 = 화이팅
  assert.equal(sentenceOk('응 벌써 가야 할 시간이 돼서 그래 🥺', '', []), false); // 남친 일정 지어내기
  assert.equal(sentenceOk('너 이제 출근해야 하지?', '', []), true);
  const { isChatMeta } = await import('../memory/reflect');
  for (const [key, text] of [['헬로', '헬로'], ['안녕', '안녕'], ['나', '죽은 줄 알았다'], ['회사', '회사다']]) assert.ok(isChatMeta({ key, text }), key);
  assert.ok(!isChatMeta({ key: '반차', text: '다래끼 나서 반차 씀' }));
});
