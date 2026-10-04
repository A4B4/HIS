// 1단계 지각 (LLM): 모델이 그녀의 감정을 자유롭게 읽고, 욕구 8가지 중 하나를 고른다.
// 목록에 없는 감정(애도, 반려동물 걱정 등)도 새 규칙 없이 다룰 수 있게 하는 핵심.
// 출력은 JSON 스키마로 강제. 실패하면 규칙 지각을 그대로 쓴다.
// 같은 대화 메시지 뒤에 판단 지시만 붙여 호출하므로, 이어지는 답장 생성과 프롬프트 앞부분(캐시)을 공유한다.
import type { Engine } from '../engine';
import type { Lang } from '../i18n';
import type { Msg } from '../logic';
import type { MbtiType } from '../persona';
import prompts from '../prompts.json';
import { NEEDS, type Momentum, type Need } from './MomentumSensor';

export interface Judgement {
  feeling: string;
  need: Need;
  intensity: number;
  aboutHim: boolean;
}

export const SENSE_INSTRUCTION = prompts.sense_instruction;
export const SENSE_SCHEMA = prompts.sense_schema;

export function parseJudgement(raw: string): Judgement | null {
  try {
    const j = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
    if (!NEEDS.includes(j.need)) return null;
    const intensity = Math.min(1, Math.max(0, Number(j.intensity)));
    return { feeling: String(j.feeling ?? '').slice(0, 60), need: j.need, intensity: Number.isFinite(intensity) ? intensity : 0.5, aboutHim: Boolean(j.about_him) };
  } catch {
    return null;
  }
}

// 규칙 지각 + LLM 판단 합치기. 안전장치는 규칙이 우선한다.
export function mergeJudgement(rules: Momentum, j: Judgement | null): Momentum {
  if (!j) return rules;
  if (rules.risk === 'crisis') return { ...rules, feeling: j.feeling, source: 'llm' }; // 위기 키워드는 항상 위기
  if (rules.need === 'space') return { ...rules, feeling: j.feeling, source: 'llm' }; // 분명한 거리 요청은 존중
  return {
    ...rules,
    need: j.need,
    risk: j.need === 'crisis' ? 'crisis' : 'none', // 키워드 없이 모델이 위기를 읽은 경우도 위기로
    intensity: Math.max(rules.intensity, j.intensity),
    aboutHim: rules.aboutHim || j.aboutHim,
    feeling: j.feeling,
    source: 'llm',
  };
}

export async function judgeNeed(engine: Engine, history: Msg[], lang: Lang, type: MbtiType, timeoutMs = 20_000): Promise<Judgement | null> {
  if (!engine.judge) return null;
  const timeout = new Promise<null>((r) => setTimeout(() => r(null), timeoutMs));
  const run = engine
    .judge(history, lang, type, SENSE_INSTRUCTION, SENSE_SCHEMA)
    .then(parseJudgement)
    .catch(() => null);
  return Promise.race([run, timeout]);
}
