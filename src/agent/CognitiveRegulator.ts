// 2단계 판단: 지각한 욕구로 '이번 답장에 꼭 필요한 지침'만 고른다. 욕구는 8가지로 고정 → 새 감정마다 규칙을 늘리지 않는다.
// 항상 적용되는 핵심 규칙(정체성·금지·말투)은 system에 고정. 태세 지침 1개 + 상황 지침(최대 3개)을 골라 마지막 턴에 주입.
// → system 프롬프트가 매 턴 같아서 llama.rn 프롬프트 캐시가 재사용되고, 무관한 규칙이 섞여 새는 일이 줄어든다.
import type { Lang } from '../i18n';
import prompts from '../prompts.json';
import type { Intent, Momentum } from './MomentumSensor';
import type { TopicFlow } from './TopicTracker';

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

// 욕구 → 욕구 지침 1개 + (규칙이 잡은) 상황 지침 보조. 남친 일정(바쁨·근무)은 없음 → 언제든 바로 공감
// flow: 화제 흐름 → 파고들기(dig, 기본) 또는 마무리 신호(waning)
export function regulate(m: Momentum, lang: Lang, flow: TopicFlow = { invite: false, waning: false }): Strategy {
  const stance: Stance = m.risk === 'crisis' ? 'crisis' : m.need;
  if (stance === 'crisis' || stance === 'space') {
    // 위기·거리두기: 욕구 지침만. 다른 지침·자기 얘기 모두 끔 (위기 상담 번호는 guard가 덧붙임)
    return { stance, directives: [], selfDisclosure: false, note: block(stance, [], lang) };
  }
  if (m.sensitive) {
    // 논란 주제: 다른 지침 없이 화제 돌리기(또는 전문가 권유)만. 자기 얘기·파고들기 끔
    const key: DirectiveKey = m.sensitive === 'advice' ? 'advice' : 'redirect';
    return { stance, directives: [key], selfDisclosure: false, note: block(stance, [key], lang, flow.anchor) };
  }
  const directives = ORDER.filter((i) => m.intents.includes(i)).slice(0, MAX_DIRECTIVES) as DirectiveKey[];
  // 자기 얘기: 그녀가 남친을 챙겼거나 일상 교감일 때만. 힘든 대화에서는 금지 (대화의 중심은 그녀)
  const selfDisclosure = !HEAVY_NEEDS.includes(stance) && (m.aboutHim || stance === 'connect');
  if (selfDisclosure) directives.push('self_disclosure');
  // 질문은 격 턴으로: 직전에 물었거나 힘든 얘기면 묻지 않고 들어 주기 ("궁금해?"라고 하면 바로 묻기)
  // 실사용(진단 5차): dig가 매 턴 붙어 "어떤 상황에서 그런 생각이 제일 많이 들었어?"류 질문 연발
  if (flow.closing) directives.push('goodnight'); // 자러 가거나 마치려 하면 질문 없이 마무리 (물었으면 짧게 답하고)
  else if (flow.question && !flow.invite) directives.push('answer'); // 그녀가 물었으면 되묻지 말고 먼저 답
  else if (m.carry) directives.push('carry'); // 새 얘기 받아 주며 아까 마음 한 번 챙기기
  else if (flow.waning && !flow.invite) directives.push('waning');
  else if (!flow.invite && (flow.asked || HEAVY_NEEDS.includes(stance))) directives.push('listen');
  else directives.push('dig');
  return { stance, directives, selfDisclosure, note: block(stance, directives, lang, m.carry) };
}

function block(stance: Stance, keys: DirectiveKey[], lang: Lang, anchor?: string): string {
  const topic = anchor ? `"${anchor.replace(/"/g, "'")}"` : prompts.anchor_default[lang];
  const lines = [prompts.stances[stance][lang], ...keys.map((k) => prompts.directives[k][lang].replace('{anchor}', topic))];
  return `${prompts.directive_label[lang]}\n${lines.join('\n')}`;
}
