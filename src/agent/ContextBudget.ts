// 자기 제어형 컨텍스트 관리 (토큰 다이어트): 기기에서 실측한 속도로 이번 턴에 넣을 맥락의 양을 스스로 정한다.
// 프롬프트 앞부분(system + few-shot)은 캐시되므로 매 턴 새로 계산되는 건 '직전 대화 1회 + 판단 블록'뿐 →
// 그 부분이 목표 시간 안에 처리되도록, 꼭 필요한 지침(태세·상황)은 항상 넣고 나머지(기억·흐름·말투)는 우선순위대로 채운다.
// LLM 욕구 판단도 실측 시간이 너무 길면 건너뛰고 규칙으로 (규칙이 확정한 답은 오답 0 — 오디션 v7.7).
import type { Lang } from '../i18n';
import type { Msg } from '../logic';
import type { Memory } from '../memory/logic';
import type { Pattern } from '../mood';
import { moodNote } from '../mood';
import prompts from '../prompts.json';

export interface Perf {
  promptTps: number; // 프롬프트 처리 속도 (토큰/초, 지수 이동 평균)
  judgeMs: number | null; // LLM 욕구 판단 1회 시간 (실측 전 null)
  samples: number;
  genTps?: number; // 답장 생성 속도 (지수 이동 평균) — 발열 추정 (DeviceTier)
  genBase?: number; // 평소 생성 속도 = 최고치, 천천히 내려감 (기기가 원래 느리면 그게 평소가 됨)
  genN?: number;
}

export const DEFAULT_PERF: Perf = { promptTps: 40, judgeMs: null, samples: 0 }; // 실측 전 보수적 가정 (중급 폰 CPU)
export const TARGET_PROMPT_MS = 5000; // 이번 턴 새 프롬프트 처리 목표
export const JUDGE_MAX_MS = 10_000; // 판단이 이보다 오래 걸리는 기기면 규칙만 사용
const ALPHA = 0.3;
export const MIN_OPTIONAL = 60; // 아무리 느려도 가장 중요한 맥락 1개(기억 한 줄 정도)는 넣음 — 기억이 아예 사라지면 '나를 아는 존재'가 깨짐

export function updatePerf(p: Perf, s: { promptTokens?: number; promptMs?: number; judgeMs?: number; genTps?: number; predicted?: number }): Perf {
  const ema = (old: number, v: number) => (p.samples === 0 ? v : old + ALPHA * (v - old));
  const next = { ...p };
  if (s.genTps && (s.predicted ?? 0) >= 20) {
    // 짧은 생성은 잡음
    next.genTps = p.genTps == null ? s.genTps : p.genTps + ALPHA * (s.genTps - p.genTps);
    next.genBase = Math.max(s.genTps, (p.genBase ?? 0) * 0.995);
    next.genN = (p.genN ?? 0) + 1;
  }
  if (s.promptTokens && s.promptMs && s.promptTokens >= 20) next.promptTps = ema(p.promptTps, (s.promptTokens / s.promptMs) * 1000); // 너무 짧은 샘플은 잡음
  if (s.judgeMs != null) next.judgeMs = p.judgeMs == null ? s.judgeMs : p.judgeMs + ALPHA * (s.judgeMs - p.judgeMs);
  next.samples = p.samples + 1;
  return next;
}

export function judgeAllowed(p: Perf): boolean {
  return p.judgeMs == null || p.judgeMs <= JUDGE_MAX_MS;
}

// 대략적 토큰 수 (Gemma 계열: 영어 ~4자, 한·일 ~1.8자 / 토큰)
export function estTokens(text: string, lang: Lang): number {
  return Math.ceil(text.length / (lang === 'en' ? 4 : 1.8));
}

export interface Candidate {
  text: string;
  priority: number; // 낮을수록 먼저
  group?: 'memory'; // 같은 묶음은 머리말을 한 번만
}

export interface ContextPlan {
  note: string;
  used: number; // 선택된 선택 맥락 토큰
  budget: number;
  dropped: number; // 예산 때문에 뺀 후보 수
}

const header = (g: Candidate['group'], lang: Lang) => (g === 'memory' ? prompts.memory_label[lang] : '');

// 필수(태세·상황 지침)는 항상, 선택 맥락은 남은 예산 안에서 우선순위대로
export function planContext(mandatory: string, candidates: Candidate[], lang: Lang, perf: Perf, historyTokens: number): ContextPlan {
  const total = Math.floor((perf.promptTps * TARGET_PROMPT_MS) / 1000);
  const budget = Math.max(MIN_OPTIONAL, total - historyTokens - estTokens(mandatory, lang));
  const chosen: Candidate[] = [];
  let used = 0;
  const groups = new Set<string>();
  for (const c of [...candidates].sort((a, b) => a.priority - b.priority)) {
    const extra = estTokens(c.text, lang) + (c.group && !groups.has(c.group) ? estTokens(header(c.group, lang), lang) : 0);
    if (used + extra > budget) continue; // 큰 후보는 건너뛰고 작은 후보는 계속 시도
    used += extra;
    if (c.group) groups.add(c.group);
    chosen.push(c);
  }
  const mem = chosen.filter((c) => c.group === 'memory');
  const rest = chosen.filter((c) => !c.group);
  const parts = [mandatory, mem.length ? [header('memory', lang), ...mem.map((c) => c.text)].join('\n') : '', ...rest.map((c) => c.text)];
  return { note: parts.filter(Boolean).join('\n'), used, budget, dropped: candidates.length - chosen.length };
}

// 맥락 후보: 관련 기억(꺼내기 점수 순) > 최근 위기 흐름 > 그 외 흐름 > 말투
export function contextCandidates(memories: Memory[], mood: Pattern | null, style: string, lang: Lang): Candidate[] {
  const out: Candidate[] = memories.map((m, i) => ({ text: `- ${m.text}`, priority: 1 + i * 0.1, group: 'memory' as const }));
  if (mood) out.push({ text: moodNote(mood, lang), priority: mood.kind === 'recent_crisis' ? 0.5 : 2 });
  if (style) out.push({ text: style, priority: 3 });
  return out;
}

// 이번 턴에 캐시 밖으로 새로 계산될 대화 토큰 (직전 그녀 말 + 직전 남친 답 + 지금 그녀 말)
export function freshHistoryTokens(history: Msg[], lang: Lang): number {
  const groups: Msg[][] = []; // 끝에서부터 같은 화자 묶음 3개
  for (let i = history.length - 1; i >= 0; i--) {
    const last = groups[groups.length - 1];
    if (last && last[0].sender === history[i].sender) last.unshift(history[i]);
    else if (groups.length === 3) break;
    else groups.push([history[i]]);
  }
  return estTokens(groups.flat().map((m) => m.text).join('\n'), lang);
}
