// 2단계 판단: 지각 결과로 '이번 답장에 꼭 필요한 지침'만 고른다.
// 항상 적용되는 핵심 규칙(정체성·금지·말투)은 system에 고정. 태세 지침 1개 + 상황 지침(최대 3개)을 골라 마지막 턴에 주입.
// → system 프롬프트가 매 턴 같아서 llama.rn 프롬프트 캐시가 재사용되고, 무관한 규칙이 섞여 새는 일이 줄어든다.
import type { Lang } from '../i18n';
import prompts from '../prompts.json';
import { circadianBlock } from '../circadian';
import type { Intent, Momentum } from './MomentumSensor';

type DirectiveKey = keyof typeof prompts.directives;
export type Stance = keyof typeof prompts.stances;

export interface Strategy {
  stance: Stance; // 태세 지침(prompts.json stances)이 항상 1개 들어감
  directives: DirectiveKey[];
  selfDisclosure: boolean; // 남친 자신의 하루 얘기 허용 여부
  note: string; // 마지막 user 턴에 붙일 판단 블록 ('' 이면 없음)
}

const ORDER: Intent[] = ['self_blame', 'complaint', 'reassure_check', 'subtext', 'jealousy', 'appearance', 'anniversary', 'good_news', 'ask_about_him'];
const MAX_DIRECTIVES = 3; // 소형 모델이 헷갈리지 않게 상한

export function regulate(m: Momentum, lang: Lang, now: Date = new Date()): Strategy {
  if (m.risk === 'crisis') {
    // 위기: 다른 지침·자기 얘기 모두 끔. 상담 번호는 guard가 코드로 덧붙임
    return { stance: 'crisis', directives: [], selfDisclosure: false, note: block('crisis', [], lang) };
  }
  const intents = ORDER.filter((i) => m.intents.includes(i));
  const heavyIntent = intents.some((i) => i === 'self_blame' || i === 'distance' || i === 'complaint');
  const heavy = m.mood === 'heavy' || heavyIntent;
  // 자기 얘기: 그녀가 남친의 하루를 물었을 때(그녀가 "너도 피곤하지?"라고 해도 허용),
  // 또는 다른 의도 없는 가벼운 톡일 때만. 힘든 대화에서는 금지 (대화의 중심은 그녀)
  const selfDisclosure = intents.includes('ask_about_him')
    ? !heavyIntent
    : !heavy && intents.length === 0 && m.mood === 'light';
  const stance: Stance = m.intents.includes('distance')
    ? 'distance'
    : heavy
      ? 'comfort'
      : intents.includes('good_news')
        ? 'celebrate'
        : 'everyday';
  // 거리두기: 태세 지침만 (다른 의도가 섞여도 존중이 우선)
  const directives: DirectiveKey[] =
    stance === 'distance'
      ? []
      : (intents.filter((i) => i !== 'ask_about_him' && i !== 'distance' && i !== 'good_news') as DirectiveKey[]).slice(0, MAX_DIRECTIVES);
  if (selfDisclosure && stance !== 'distance') directives.push('self_disclosure');
  return { stance, directives, selfDisclosure: directives.includes('self_disclosure'), note: block(stance, directives, lang, directives.includes('self_disclosure') ? now : undefined) };
}

// 판단 블록 = 라벨 + 태세 지침 + 상황 지침(최대 3개) + (자기 얘기 허용 시) 가상 일과
function block(stance: Stance, keys: DirectiveKey[], lang: Lang, now?: Date): string {
  const lines = [prompts.stances[stance][lang], ...keys.map((k) => prompts.directives[k][lang])];
  if (now) lines.push(circadianBlock(lang, now));
  return `${prompts.directive_label[lang]}\n${lines.join('\n')}`;
}
