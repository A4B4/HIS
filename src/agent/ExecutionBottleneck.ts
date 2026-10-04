// 3단계 실행: 지각(1: 규칙 + LLM 욕구 판단) → 판단(2) → 판단 블록 + 기억 블록 조립 → 온디바이스 추론 → 후처리.
// 반환값의 mood는 타이핑 호흡, event는 일정 안부 예약에 쓰인다.
import type { Engine } from '../engine';
import { finalizeReply } from '../guard';
import type { Lang } from '../i18n';
import type { Msg } from '../logic';
import type { MbtiType } from '../persona';
import { sense, type Momentum } from './MomentumSensor';
import { judgeNeed, mergeJudgement, needsJudge } from './NeedJudge';
import { regulate, type Strategy } from './CognitiveRegulator';

export interface Turn {
  text: string; // 화면에 보낼 최종 답장 (분할 전)
  momentum: Momentum;
  strategy: Strategy;
}


export async function runTurn(
  engine: Engine,
  history: Msg[],
  userText: string,
  lang: Lang,
  type: MbtiType,
  now: Date = new Date(),
  aiSense = true, // LLM 욕구 판단 사용 (엔진이 지원할 때)
  memory = '', // 장기 기억 블록 (memory/store.recallMemories → memoryNote). 위기 때는 쓰지 않음
): Promise<Turn> {
  const rules = sense(userText, now);
  // 규칙이 확실하면 LLM 판단을 건너뜀 (지연 절약)
  const momentum = aiSense && needsJudge(rules) ? mergeJudgement(rules, await judgeNeed(engine, history, lang, type)) : rules;
  const strategy = regulate(momentum, lang);
  const note = [strategy.note, strategy.stance === 'crisis' ? '' : memory].filter(Boolean).join('\n');
  const raw = await engine.reply(history, lang, type, note || undefined);
  return { text: finalizeReply(userText, raw, lang), momentum, strategy };
}
