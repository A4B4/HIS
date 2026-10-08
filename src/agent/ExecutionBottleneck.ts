// 한 턴의 자율 사이클: 인지(규칙 지각 + 필요할 때만 LLM 판단) → 추론(태세·지침 결정, 실측 속도로 맥락 예산 배분)
// → 행동(온디바이스 생성 → 가드레일: 추측 차단·단문·위기 안내). 상태 갱신(감정 기록·기억 정리·속도 학습)은 호출부(useChat·llm)가 이어서.
// 반환값의 momentum은 타이핑 호흡·감정 기록, plan은 맥락 예산 사용량(설정 화면 표시).
import type { Engine } from '../engine';
import prompts from '../prompts.json';
import { dropAdvice, dropQuestions, dropRepeatProbe, dropRepeats, dropStockRepeats, sentenceList, finalizeReply, firstSentence, looksGarbled, sentenceOk } from '../guard';
import type { Lang } from '../i18n';
import { timeSlot, type Msg, type TimeSlot } from '../logic';
import { callNameLine, herCalls, type MbtiType } from '../persona';
import { breakLoop, headOf, loopCheck } from './LoopDetector';
import { lessonHints, strictQuestions, type Lessons } from '../lessons';
import { ABOUT_HER } from '../memory/logic';
import { NEEDS, sense, withInertia, type Momentum, type Need } from './MomentumSensor';
import { judgeNeed, mergeJudgement, needsJudge } from './NeedJudge';
import { MOVES, regulate, ruleMove, selfPlanNote, type Move, type Strategy } from './CognitiveRegulator';
import { topicFlow } from './TopicTracker';
import { DEFAULT_PERF, freshHistoryTokens, judgeAllowed, planContext, type Candidate, type ContextPlan, type Perf } from './ContextBudget';

export interface Turn {
  text: string; // 화면에 보낼 최종 답장 (분할 전)
  momentum: Momentum;
  strategy: Strategy;
  plan: ContextPlan;
  streamed?: string; // 생성 중 먼저 보낸 첫 문장
  loop?: string; // 반복 틀 경고·차단 (진단)
}


const NOW_LABEL: Record<Lang, string> = { ko: '[지금]', en: '[Now]', ja: '[今]' };
// 시각에 하루 중 때를 붙임 — 숫자만으론 4B가 아침 7:52에 "하루 마무리 잘 하고 있어?" (진단 1008-1222)
const SLOT_LABEL: Record<Lang, Record<TimeSlot, string>> = {
  ko: { morning: '아침', lunch: '점심', evening: '오후·저녁', night: '밤', lateNight: '새벽' },
  en: { morning: 'morning', lunch: 'midday', evening: 'afternoon/evening', night: 'night', lateNight: 'late night' },
  ja: { morning: '朝', lunch: '昼', evening: '午後・夕方', night: '夜', lateNight: '深夜' },
};

export async function runTurn(
  engine: Engine,
  history: Msg[],
  userText: string,
  lang: Lang,
  type: MbtiType,
  now: Date = new Date(),
  aiSense = true, // LLM 욕구 판단 사용 (엔진이 지원할 때)
  context: string | Candidate[] = '', // 판단 블록 뒤 맥락 후보: 기억·흐름·말투 (ContextBudget.contextCandidates). 위기 때는 쓰지 않음
  perf: Perf = DEFAULT_PERF, // 기기 실측 속도 → 맥락 예산·판단 여부
  onFirst?: (sentence: string) => void, // 첫 문장이 완성되면 바로 (가드레일 통과 시)
  lessons: Lessons = {}, // 자기 교정 기억: 그녀가 전에 불만을 보인 것 → 판단 단서 + 질문 박자
  agenda = '', // 캘린더: 오늘·내일 그녀 일정 (calendar.agendaLine) — 예산과 무관하게 꼭 (날짜 기억은 검색 대신 확실하게)
): Promise<Turn> {
  // 1) 인지
  let i = history.length;
  while (i > 0 && history[i - 1].sender === 'me') i--; // 지금 답할 메시지 묶음 앞까지
  const earlier = history.slice(0, i).filter((m) => m.sender === 'me').reverse();
  const rules = withInertia(sense(userText, now), userText, earlier, now.getTime()); // 짧은 맞장구는 직전 무거운 태세 유지
  // 규칙이 확실하면, 또는 이 기기에서 판단이 너무 느리면 LLM 판단을 건너뜀
  const momentum = aiSense && needsJudge(rules) && judgeAllowed(perf) ? mergeJudgement(rules, await judgeNeed(engine, history, lang, type)) : rules;
  // 2) 추론: 규칙은 단서·안전장치, 판단은 모델이 답장 첫 줄(PLAN)에서 스스로 — v10 자율 판단 (별도 판단 호출 없음, +10토큰)
  const flow = topicFlow(history, userText);
  const rulesStrategy = regulate(momentum, lang, flow);
  const forced = rulesStrategy.stance === 'crisis' || rulesStrategy.stance === 'space' || !!momentum.sensitive; // 안전: 규칙 고정
  const cands: Candidate[] = rulesStrategy.stance === 'crisis' ? [] : typeof context === 'string' ? (context ? [{ text: context, priority: 1 }] : []) : context;
  const recentBf = history.slice(-12).filter((m) => m.sender === 'bf').map((m) => m.text);
  const loop = loopCheck(history, lang, herCalls()); // 같은 첫마디·끝말 2연속 → 경고, 3연속 → 이번 답장에서 뺌 / 존댓말 이탈 → 경고
  // 지금 시각 (진단 6차: 저녁 8시에 "혹시 아침 일찍 가려고?") + 한동안 이름을 안 불렀으면 이번에 부르기
  const clock = `${NOW_LABEL[lang]} ${prompts.weekdays[lang][now.getDay()]} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} (${SLOT_LABEL[lang][timeSlot(now)]})`;
  // 대화 공백: 지난 대화와 3시간+ 떨어졌으면 옛 화제를 잇지 말고 지금 말에 답하게 (진단 8차: 아침 "일어났니"에 전날 밤 찜질 얘기)
  const gapH = i > 0 && i < history.length ? (history[i].ts - history[i - 1].ts) / 3_600_000 : 0;
  const gapHint = gapH >= 3 ? [`${Math.floor(gapH)} hours passed since your last talk: reply to what she says now, don't continue the old topic`] : [];
  const note = selfPlanNote(rulesStrategy, momentum, flow, lang, !needsJudge(momentum), [...gapHint, ...lessonHints(lessons, now.getTime()), ...loop.hints]);
  // 직전에 물었음 — "질문 많아"를 2번+ 들었으면 최근 말풍선 6개 중 질문이 있어도 (이번엔 묻지 않고 들어 주기)
  const askedRecently = !!flow.asked || (strictQuestions(lessons, now.getTime()) && recentBf.slice(-6).some((t) => /[?？]/.test(t)));
  // 그녀가 자기에 대해 물으면 기억은 예산과 무관하게 꼭 넣음 (빠지면 막연한 답 → "회피하시남")
  const aboutHer = ABOUT_HER.test(userText);
  const mem = aboutHer ? cands.filter((c) => c.group === 'memory') : [];
  const herNote = mem.length ? [prompts.memory_label[lang], ...mem.map((c) => c.text)].join('\n') : '';
  const mandatory = [note, herNote, clock, agenda, callNameLine(lang, recentBf)].filter(Boolean).join('\n');
  const plan = planContext(mandatory, aboutHer ? cands.filter((c) => c.group !== 'memory') : cands, lang, perf, freshHistoryTokens(history, lang));
  // 모델의 할 일 → 최종 할 일: 자러 가면 마무리 고정, 직전에 물었으면 이번엔 묻지 않음(취조 방지, "궁금해?"면 예외)
  const finalMove = (m: Move | undefined): Move => {
    if (flow.closing) return 'wrapup';
    // 그녀가 물었으면 답하기 고정 — 모델이 단서를 받고도 '묻기'를 고름 (진단 8차: "난 어떤 사람 같니?" 2번 회피 → "왜 답변 회피하시남")
    if (flow.question && !flow.invite) return 'answer';
    const mv = m ?? ruleMove(rulesStrategy);
    return mv === 'ask' && askedRecently && !flow.invite ? 'listen' : mv;
  };
  // 스트리밍 첫 문장용(최종 판단 전): 마무리, 또는 들어 주기 + (규칙상 힘든 얘기·직전에 물음)이면 질문 문장은 먼저 안 보냄
  const silent = (mv: Move) => mv === 'wrapup' || (mv === 'listen' && (askedRecently || ['comfort', 'reassurance', 'crisis'].includes(rulesStrategy.stance)));
  // 3) 행동 + 가드레일 (근거 = 그녀가 최근 한 말 + 기억)
  const evidence = [...history.slice(-8).filter((m) => m.sender === 'me').map((m) => m.text), userText, ...cands.map((c) => c.text)].join('\n');
  let streamed: string | undefined;
  const onText = onFirst
    ? (soFar: string) => {
        if (streamed) return;
        const p = readPlan(soFar);
        if (!p) return; // 판단 줄을 아직 쓰는 중
        const s = firstSentence(p.body);
        const mv = finalMove(p.move);
        if (s && sentenceOk(s, evidence, recentBf, lang) && !((silent(mv) || mv === 'answer') && /[?？]/.test(s)) && !(loop.head && headOf(s) === loop.head)) {
          streamed = s;
          onFirst(s);
        }
      }
    : undefined;
  const out = await engine.reply(history, lang, type, plan.note || undefined, onText);
  const self = readPlan(out, true)!;
  // 욕구: 안전은 규칙 고정, 규칙이 확실하면 규칙, 모르면 모델 (PC 120문장: 하이브리드 112 vs 모델만 103 vs 규칙만 84 — audition/RESULTS.md)
  const useSelf = !forced && needsJudge(momentum) && !!self.need;
  const need = forced ? rulesStrategy.stance : useSelf ? self.need! : momentum.need;
  const move = finalMove(self.move);
  const decided: Momentum = useSelf ? { ...momentum, need, source: 'self' } : momentum;
  const strategy: Strategy = { ...rulesStrategy, stance: need, move };
  const raw = self.body;
  const heavy = need === 'comfort' || need === 'reassurance' || need === 'crisis';
  // 질문 삭제: 마무리, 또는 '들어 주기'인데 힘든 얘기이거나 직전에 물었을 때. 가벼운 일상에선 모델이 묻게 둠 (실험: listen 101/120로 쏠림 → 다 막으면 대화가 수동적)
  const noQuestion = move === 'wrapup' || (move === 'listen' && (heavy || askedRecently));
  // 그녀 말을 그대로 따라 하는 문장도 뺌 (진단 6차: "달리고있음 / 아무 생각이 나지않아" → 남친이 같은 두 줄을 그대로 보냄)
  const recentHer = history.slice(-6).filter((m) => m.sender === 'me').map((m) => m.text);
  const cleaned = dropRepeatProbe(dropRepeats(finalizeReply(userText, raw, lang, evidence), [...recentBf, ...recentHer]), recentBf);
  const advised = dropStockRepeats(heavy ? dropAdvice(cleaned, userText) : cleaned, recentBf); // 힘든 얘기엔 묻지 않은 조언 빼기 + 상투 위로 반복 빼기
  // 답하기인데 첫 문장부터 되물으면(회피) 질문을 빼고 답만 — 답이 없으면 그대로
  const dodging = move === 'answer' && /[?？]/.test(sentenceList(advised)[0] ?? '');
  const text = breakLoop(noQuestion || dodging ? dropQuestions(advised) : advised, loop);
  if (!text.trim() && !streamed) throw new Error('empty reply');
  if (looksGarbled(text, lang)) throw new Error('garbled reply'); // 깨진 출력은 보내지 않음 → 호출부가 다시 시도 // 실기기: 빈 말풍선 → 호출부가 다시 시도
  const loopNote = loop.hints.length ? [loop.head ? `cut-head:${loop.head}` : '', loop.tail ? `cut-tail:${loop.tail}` : '', loop.drift ? 'drift' : 'warn'].filter(Boolean).join(' ') : '';
  return { text, momentum: decided, strategy, plan, streamed, ...(loopNote ? { loop: loopNote } : {}) };
}

// 모델 출력 첫 줄의 판단("PLAN: need=comfort move=listen")을 읽고 떼어 냄. 스트리밍 중 아직 쓰는 중이면 null
// 형식을 안 지키면 판단 없이 본문 그대로 (규칙 기본값으로 진행)
const PLAN_LINE = /^\s*PLAN:\s*need\s*=\s*([a-z]+)\W+move\s*=\s*([a-z]+)[^\n]*(\n|$)/i;
export function readPlan(text: string, final = false): { need?: Need; move?: Move; body: string } | null {
  const t = text.trimStart();
  if (!final && /^P(L(A(N(:[^\n]*)?)?)?)?$/i.test(t)) return null;
  const m = t.match(PLAN_LINE);
  if (!m) return { body: text };
  const need = NEEDS.includes(m[1].toLowerCase() as Need) ? (m[1].toLowerCase() as Need) : undefined;
  const move = MOVES.includes(m[2].toLowerCase() as Move) ? (m[2].toLowerCase() as Move) : undefined;
  return { need, move, body: t.slice(m[0].length) };
}
