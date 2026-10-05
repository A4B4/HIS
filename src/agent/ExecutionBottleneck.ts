// 한 턴의 자율 사이클: 인지(규칙 지각 + 필요할 때만 LLM 판단) → 추론(태세·지침 결정, 실측 속도로 맥락 예산 배분)
// → 행동(온디바이스 생성 → 가드레일: 추측 차단·단문·위기 안내). 상태 갱신(감정 기록·기억 정리·속도 학습)은 호출부(useChat·llm)가 이어서.
// 반환값의 momentum은 타이핑 호흡·감정 기록, plan은 맥락 예산 사용량(설정 화면 표시).
import type { Engine } from '../engine';
import prompts from '../prompts.json';
import { dropAdvice, dropQuestions, dropRepeatProbe, dropRepeats, finalizeReply, firstSentence, looksGarbled, sentenceOk } from '../guard';
import type { Lang } from '../i18n';
import type { Msg } from '../logic';
import { callNameLine, type MbtiType } from '../persona';
import { sense, withInertia, type Momentum } from './MomentumSensor';
import { judgeNeed, mergeJudgement, needsJudge } from './NeedJudge';
import { regulate, type Strategy } from './CognitiveRegulator';
import { topicFlow } from './TopicTracker';
import { DEFAULT_PERF, freshHistoryTokens, judgeAllowed, planContext, type Candidate, type ContextPlan, type Perf } from './ContextBudget';

export interface Turn {
  text: string; // 화면에 보낼 최종 답장 (분할 전)
  momentum: Momentum;
  strategy: Strategy;
  plan: ContextPlan;
  streamed?: string; // 생성 중 먼저 보낸 첫 문장
}


const NOW_LABEL: Record<Lang, string> = { ko: '[지금]', en: '[Now]', ja: '[今]' };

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
): Promise<Turn> {
  // 1) 인지
  let i = history.length;
  while (i > 0 && history[i - 1].sender === 'me') i--; // 지금 답할 메시지 묶음 앞까지
  const earlier = history.slice(0, i).filter((m) => m.sender === 'me').reverse();
  const rules = withInertia(sense(userText, now), userText, earlier, now.getTime()); // 짧은 맞장구는 직전 무거운 태세 유지
  // 규칙이 확실하면, 또는 이 기기에서 판단이 너무 느리면 LLM 판단을 건너뜀
  const momentum = aiSense && needsJudge(rules) && judgeAllowed(perf) ? mergeJudgement(rules, await judgeNeed(engine, history, lang, type)) : rules;
  // 2) 추론: 태세·지침 + 예산 안의 맥락
  const strategy = regulate(momentum, lang, topicFlow(history, userText));
  const cands: Candidate[] = strategy.stance === 'crisis' ? [] : typeof context === 'string' ? (context ? [{ text: context, priority: 1 }] : []) : context;
  const recentBf = history.slice(-12).filter((m) => m.sender === 'bf').map((m) => m.text);
  // 지금 시각 (진단 6차: 저녁 8시에 "혹시 아침 일찍 가려고?") + 한동안 이름을 안 불렀으면 이번에 부르기
  const clock = `${NOW_LABEL[lang]} ${prompts.weekdays[lang][now.getDay()]} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const mandatory = [strategy.note, clock, callNameLine(lang, recentBf)].filter(Boolean).join('\n');
  const plan = planContext(mandatory, cands, lang, perf, freshHistoryTokens(history, lang));
  // 3) 행동 + 가드레일 (근거 = 그녀가 최근 한 말 + 기억)
  const evidence = [...history.slice(-8).filter((m) => m.sender === 'me').map((m) => m.text), userText, ...cands.map((c) => c.text)].join('\n');
  // 질문 금지 턴: 들어 주기·답이 짧아짐·마무리 — 모델이 물어도 코드로 뺌
  const noQuestion = strategy.directives.some((d) => d === 'listen' || d === 'waning' || d === 'goodnight');
  let streamed: string | undefined;
  const onText = onFirst
    ? (soFar: string) => {
        if (streamed) return;
        const s = firstSentence(soFar);
        if (s && sentenceOk(s, evidence, recentBf, lang) && !(noQuestion && /[?？]/.test(s))) {
          streamed = s;
          onFirst(s);
        }
      }
    : undefined;
  const raw = await engine.reply(history, lang, type, plan.note || undefined, onText);
  const heavy = strategy.stance === 'comfort' || strategy.stance === 'reassurance';
  // 그녀 말을 그대로 따라 하는 문장도 뺌 (진단 6차: "달리고있음 / 아무 생각이 나지않아" → 남친이 같은 두 줄을 그대로 보냄)
  const recentHer = history.slice(-6).filter((m) => m.sender === 'me').map((m) => m.text);
  const cleaned = dropRepeatProbe(dropRepeats(finalizeReply(userText, raw, lang, evidence), [...recentBf, ...recentHer]), recentBf);
  const advised = heavy ? dropAdvice(cleaned, userText) : cleaned; // 힘든 얘기엔 묻지 않은 조언 빼기
  const text = noQuestion ? dropQuestions(advised) : advised;
  if (!text.trim() && !streamed) throw new Error('empty reply');
  if (looksGarbled(text, lang)) throw new Error('garbled reply'); // 깨진 출력은 보내지 않음 → 호출부가 다시 시도 // 실기기: 빈 말풍선 → 호출부가 다시 시도
  return { text, momentum, strategy, plan, streamed };
}
