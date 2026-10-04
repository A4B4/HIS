// 3단계 실행: 지각(1: 규칙 + LLM 욕구 판단) → 판단(2) → 기억 + 메시지 조립 → 온디바이스 추론 → 후처리.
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

// 기억(RAG) 자리: 지금은 최근 대화만. 장기 기억(임베딩 검색, 감정 이력)은 이 함수 안에서 확장한다.
function recall(history: Msg[]): Msg[] {
  return history;
}

export async function runTurn(
  engine: Engine,
  history: Msg[],
  userText: string,
  lang: Lang,
  type: MbtiType,
  now: Date = new Date(),
  aiSense = true, // LLM 욕구 판단 사용 (엔진이 지원할 때)
): Promise<Turn> {
  const rules = sense(userText, now);
  // 규칙이 확실하면 LLM 판단을 건너뜀 (지연 절약)
  const momentum = aiSense && needsJudge(rules) ? mergeJudgement(rules, await judgeNeed(engine, recall(history), lang, type)) : rules;
  const strategy = regulate(momentum, lang, now);
  const raw = await engine.reply(recall(history), lang, type, strategy.note || undefined);
  return { text: finalizeReply(userText, raw, lang), momentum, strategy };
}
