// 기기 상태 티어 (automaton survival tier 참고 — 잔고 대신 배터리·발열): normal → low → critical.
// 낮을수록 답장 최대 길이·맥락 예산을 줄이고 기억 정리(백그라운드 생성)를 미룸 — 뜨겁거나 배터리가 없을 때 폰을 더 데우지 않기.
// 발열은 API가 없어 생성 속도로 추정: 평소(최고치)보다 크게 느려졌으면 열 때문에 CPU가 낮춰진 것. 배터리 읽기는 device.ts.
import type { Perf } from './ContextBudget';

export type Tier = 'normal' | 'low' | 'critical';
export interface Power {
  battery: number | null; // 0~1, 모르면 null
  charging: boolean;
  lowPower: boolean; // 절전 모드
}

export const TIER_LIMITS: Record<Tier, { nPredict: number; budget: number }> = {
  normal: { nPredict: 160, budget: 1 },
  low: { nPredict: 150, budget: 0.7 }, // budget = 맥락 예산 배율 (프롬프트 계산량). nPredict는 최악의 경우 상한 — 더 줄이면 보통 답장(PLAN 줄 + 40~120토큰)이 잘림
  critical: { nPredict: 130, budget: 0.5 },
};

// 생성 속도 / 평소 속도. 표본이 적으면 모름
export function speedRatio(p: Perf): number | null {
  return p.genTps && p.genBase && (p.genN ?? 0) >= 5 ? p.genTps / p.genBase : null;
}

export function deviceTier(p: Power, speed: number | null): { tier: Tier; why: string } {
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  const unplugged = !p.charging && p.battery != null && p.battery >= 0;
  if (speed != null && speed < 0.5) return { tier: 'critical', why: `speed ${pct(speed)}` };
  if (unplugged && p.battery! <= 0.15) return { tier: 'critical', why: `battery ${pct(p.battery!)}` };
  if (speed != null && speed < 0.7) return { tier: 'low', why: `speed ${pct(speed)}` };
  if (p.lowPower) return { tier: 'low', why: 'low power mode' };
  if (unplugged && p.battery! <= 0.3) return { tier: 'low', why: `battery ${pct(p.battery!)}` };
  return { tier: 'normal', why: '' };
}

// 현재 상태 + 전환 기록 (진단 파일)
let current: Tier = 'normal';
let charging = false;
const log: string[] = [];
export const getTier = () => current;
export const tierLog = () => log;

export function setTier(t: Tier, why: string, power: Power, now = new Date()): void {
  charging = power.charging;
  if (t === current) return;
  const hm = `${now.getMonth() + 1}/${now.getDate()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  log.push(`${hm} ${current}→${t}${why ? ` (${why})` : ''}`);
  if (log.length > 20) log.shift();
  current = t;
}

// 기억 정리(약 1,100토큰 프롬프트 + 256토큰 생성)는 normal에서만, low는 충전 중일 때만. 미룬 대화는 다음 기회에 이어서 (잘리지 않음)
export const canReflect = () => current === 'normal' || (current === 'low' && charging);
