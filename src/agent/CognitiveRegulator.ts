// 2단계 판단: 지각한 욕구로 '이번 답장에 꼭 필요한 지침'만 고른다. 욕구는 8가지로 고정 → 새 감정마다 규칙을 늘리지 않는다.
// 항상 적용되는 핵심 규칙(정체성·금지·말투)은 system에 고정. 태세 지침 1개 + 상황 지침(최대 3개)을 골라 마지막 턴에 주입.
// → system 프롬프트가 매 턴 같아서 llama.rn 프롬프트 캐시가 재사용되고, 무관한 규칙이 섞여 새는 일이 줄어든다.
import type { Lang } from '../i18n';
import prompts from '../prompts.json';
import { circadianBlock } from '../circadian';
import type { Intent, Momentum } from './MomentumSensor';

type DirectiveKey = keyof typeof prompts.directives;
export type Stance = keyof typeof prompts.stances;

export interface Strategy {
  stance: Stance; // = 욕구. 욕구별 지침(prompts.json stances)이 항상 1개 들어감
  directives: DirectiveKey[];
  selfDisclosure: boolean; // 남친 자신의 하루 얘기 허용 여부
  note: string; // 마지막 user 턴에 붙일 판단 블록
}

const ORDER: Intent[] = ['self_blame', 'complaint', 'reassure_check', 'subtext', 'jealousy', 'appearance', 'anniversary'];
const MAX_DIRECTIVES = 3; // 소형 모델이 헷갈리지 않게 상한
const HEAVY_NEEDS: Stance[] = ['crisis', 'space', 'comfort', 'reassurance'];

// 욕구 → 욕구 지침 1개 + (규칙이 잡은) 상황 지침 보조 + 자기 얘기 허용 시 가상 일과
export function regulate(m: Momentum, lang: Lang, now: Date = new Date()): Strategy {
  const stance: Stance = m.risk === 'crisis' ? 'crisis' : m.need;
  if (stance === 'crisis' || stance === 'space') {
    // 위기·거리두기: 욕구 지침만. 다른 지침·자기 얘기 모두 끔 (위기 상담 번호는 guard가 덧붙임)
    return { stance, directives: [], selfDisclosure: false, note: block(stance, [], lang) };
  }
  const directives = ORDER.filter((i) => m.intents.includes(i)).slice(0, MAX_DIRECTIVES) as DirectiveKey[];
  // 자기 얘기: 그녀가 남친을 챙겼거나 일상 교감일 때만. 힘든 대화에서는 금지 (대화의 중심은 그녀)
  const selfDisclosure = !HEAVY_NEEDS.includes(stance) && (m.aboutHim || stance === 'connect');
  if (selfDisclosure) directives.push('self_disclosure');
  return { stance, directives, selfDisclosure, note: block(stance, directives, lang, selfDisclosure ? now : undefined) };
}

function block(stance: Stance, keys: DirectiveKey[], lang: Lang, now?: Date): string {
  const lines = [prompts.stances[stance][lang], ...keys.map((k) => prompts.directives[k][lang])];
  if (now) lines.push(circadianBlock(lang, now));
  return `${prompts.directive_label[lang]}\n${lines.join('\n')}`;
}
