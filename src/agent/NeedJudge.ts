// 1단계 지각 (LLM): 규칙이 확실히 잡지 못한 메시지만 모델이 욕구 8가지 중 하나로 판단한다.
// 목록에 없는 감정(애도, 반려동물 걱정 등)을 새 규칙 없이 다루는 역할. 출력은 JSON 스키마로 강제, 실패하면 규칙.
// 오디션 v7(72건): AI 단독 53 · 규칙 단독 54 · 하이브리드(규칙이 확실하면 규칙, 아니면 AI) 63, 이때 AI 호출 24회(33%).
// 오디션 v7.7(240건, 시나리오 40개): 하이브리드 235(97.9%) · AI 단독 211 · 규칙 단독 168. AI 위로 쏠림(112/240)은 규칙 우선으로 상쇄.
// AI는 '위로'로 쏠리는 경향(47/72)이 있어, 규칙이 무거운 감정 단어로 '위로'를 잡은 경우도 규칙을 믿는다.
// 규칙이 확실한 경우 LLM을 호출하지 않아 지연도 줄인다 (PC 기준 판단 1회 9~14초).
// 같은 대화 메시지 뒤에 판단 지시만 붙여 호출하므로, 이어지는 답장 생성과 프롬프트 앞부분(캐시)을 공유한다.
import type { Engine } from '../engine';
import type { Lang } from '../i18n';
import type { Msg } from '../logic';
import type { MbtiType } from '../persona';
import prompts from '../prompts.json';
import { NEEDS, type Momentum, type Need } from './MomentumSensor';

export interface Judgement {
  need: Need;
  aboutHim: boolean;
}

// 규칙이 '확실하다'고 보는 욕구: 구체적인 단서(위기·거리두기·자책·투정·무거운 감정 단어·좋은 소식 등)로 잡힌 경우.
// 규칙이 기본값('connect')으로 떨어졌을 때만 AI가 판단한다 → 처음 보는 감정·돌려 말한 표현 담당
const RULE_CONFIDENT: Need[] = ['crisis', 'space', 'reassurance', 'attention', 'celebrate', 'playful', 'comfort'];
export function needsJudge(rules: Momentum): boolean {
  return !RULE_CONFIDENT.includes(rules.need) && !rules.aboutHim && !rules.sensitive; // 논란 주제는 판단 없이 바로 화제 돌리기
}

export const SENSE_INSTRUCTION = prompts.sense_instruction;
export const SENSE_SCHEMA = prompts.sense_schema;

export function parseJudgement(raw: string): Judgement | null {
  try {
    const j = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
    if (!NEEDS.includes(j.need)) return null;
    return { need: j.need, aboutHim: Boolean(j.about_him) };
  } catch {
    return null;
  }
}

// 규칙 지각 + LLM 판단 합치기. 규칙이 확실하면 규칙, 아니면 LLM. 안전장치는 항상 규칙 우선.
export function mergeJudgement(rules: Momentum, j: Judgement | null): Momentum {
  if (!j || !needsJudge(rules)) return rules;
  if (j.aboutHim) return { ...rules, need: 'connect', aboutHim: true, source: 'llm' };
  return { ...rules, need: j.need, risk: j.need === 'crisis' ? 'crisis' : 'none', source: 'llm' }; // 키워드 없이 위기를 읽으면 위기
}

export async function judgeNeed(engine: Engine, history: Msg[], lang: Lang, type: MbtiType, timeoutMs = 20_000): Promise<Judgement | null> {
  if (!engine.judge) return null;
  // 호출 여부는 ExecutionBottleneck에서 needsJudge()로 먼저 판단
  const timeout = new Promise<null>((r) => setTimeout(() => r(null), timeoutMs));
  const run = engine
    .judge(history, lang, type, SENSE_INSTRUCTION, SENSE_SCHEMA)
    .then(parseJudgement)
    .catch(() => null);
  return Promise.race([run, timeout]);
}
